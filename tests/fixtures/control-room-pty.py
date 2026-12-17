"""Relay a synthetic test terminal. Never print captured output on failure."""
import errno
import os
import pty
import selectors
import signal
import sys


def exit_status(status):
    # Preserve the distinction between an explicit exit (e.g. 129) and a
    # signal death (-1, seen as 255 in the relay's eight-bit exit status).
    return os.waitstatus_to_exitcode(status)


def run_background(argv):
    worker = os.fork()
    if worker == 0:
        os.setpgid(0, 0)
        os.execv(argv[0], argv)
    _, status = os.waitpid(worker, os.WUNTRACED)
    if os.WIFSTOPPED(status):
        os.kill(worker, signal.SIGKILL)
        os.waitpid(worker, 0)
        return 125
    return exit_status(status)


def relay(argv, background):
    diagnostics = os.dup(2)
    pid, terminal = pty.fork()
    if pid == 0:
        os.dup2(diagnostics, 2)
        os.close(diagnostics)
        if background:
            return run_background(argv)
        os.execv(argv[0], argv)
    os.close(diagnostics)

    # Use a non-terminal channel for the synthetic harness to signal the
    # actual CLI process, irrespective of the relay's process group.
    os.write(2, f"test-child:{pid}\n".encode())

    def hangup(_signal, _frame):
        # Close the actual PTY master rather than synthesizing SIGHUP.
        os.close(terminal)
        sys.exit(exit_status(os.waitpid(pid, 0)[1]))

    signal.signal(signal.SIGUSR1, hangup)
    with selectors.DefaultSelector() as events:
        events.register(terminal, selectors.EVENT_READ)
        events.register(0, selectors.EVENT_READ)
        while True:
            for key, _ in events.select():
                try:
                    data = os.read(key.fd, 4096)
                except OSError as error:
                    if error.errno != errno.EIO:
                        raise
                    data = b""
                if not data and key.fd == terminal:
                    return exit_status(os.waitpid(pid, 0)[1])
                if not data:
                    events.unregister(0)
                    os.kill(pid, signal.SIGHUP)
                else:
                    os.write(1 if key.fd == terminal else terminal, data)


background = sys.argv[1] == "--background"
sys.exit(relay(sys.argv[2 if background else 1:], background))

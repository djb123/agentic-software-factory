"""Relay a synthetic test terminal. Never print captured output on failure."""
import errno
import os
import pty
import selectors
import signal
import sys


def relay():
    diagnostics = os.dup(2)
    pid, terminal = pty.fork()
    if pid == 0:
        os.dup2(diagnostics, 2)
        os.close(diagnostics)
        os.execv(sys.argv[1], sys.argv[1:])
    os.close(diagnostics)

    # Use a non-terminal channel for the synthetic harness to signal the
    # actual CLI process, irrespective of the relay's process group.
    os.write(2, f"test-child:{pid}\n".encode())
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
                    return os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1])
                if not data:
                    events.unregister(0)
                    os.kill(pid, signal.SIGHUP)
                else:
                    os.write(1 if key.fd == terminal else terminal, data)


sys.exit(relay())

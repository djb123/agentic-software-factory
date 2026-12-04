import { spawn } from "node:child_process";

export type StopReason =
  | "timeout"
  | "cancelled"
  | "output_limit"
  | "invalid_events"
  | "process_error"
  | "cleanup_failed";
/** Root exit/close and signal requests do not independently confirm descendant exit. */
export interface ProcessResult {
  exitCode: number | null;
  terminationSignal: NodeJS.Signals | null;
  stopReason?: StopReason;
}

interface ProcessOptions {
  executable: string;
  args: string[];
  cwd: string;
  input: string;
  env: NodeJS.ProcessEnv;
  timeoutMs: number;
  signal?: AbortSignal;
  onStdout: (chunk: Buffer) => void;
}

/** POSIX process groups include ordinary descendants, even if the root exits first. */
export async function runProcess(
  options: ProcessOptions,
): Promise<ProcessResult> {
  if (options.signal?.aborted) {
    return { exitCode: null, terminationSignal: null, stopReason: "cancelled" };
  }
  return new Promise((resolve) => {
    const child = spawn(options.executable, options.args, {
      cwd: options.cwd,
      env: options.env,
      shell: false,
      detached: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stopReason: StopReason | undefined;
    let closed = false;
    let settled = false;
    let terminating = false;
    let escalated = false;
    let bytes = 0;
    let exitCode: number | null = null;
    let terminationSignal: NodeJS.Signals | null = null;
    let escalation: NodeJS.Timeout | undefined;
    let deadline: NodeJS.Timeout | undefined;

    const groupSignal = (signal: NodeJS.Signals): boolean => {
      if (!child.pid) return false;
      try {
        process.kill(-child.pid, signal);
        return true;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ESRCH")
          stopReason = "cleanup_failed";
        return false;
      }
    };
    const finish = (): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      clearTimeout(escalation);
      clearTimeout(deadline);
      options.signal?.removeEventListener("abort", abort);
      child.stdin.destroy();
      child.stdout.destroy();
      child.stderr.destroy();
      resolve({
        exitCode,
        terminationSignal,
        ...(stopReason ? { stopReason } : {}),
      });
    };
    const terminate = (): void => {
      if (terminating) return;
      terminating = true;
      const exists = groupSignal("SIGTERM");
      if (!exists && closed) return finish();
      escalation = setTimeout(() => {
        groupSignal("SIGKILL");
        escalated = true;
        if (closed) finish();
      }, 250);
      deadline = setTimeout(() => {
        if (!closed) stopReason = "cleanup_failed";
        finish();
      }, 1_000);
    };
    const stop = (reason: StopReason): void => {
      stopReason ??= reason;
      terminate();
    };
    const abort = (): void => stop("cancelled");
    const timeout = setTimeout(() => stop("timeout"), options.timeoutMs);
    options.signal?.addEventListener("abort", abort, { once: true });
    child.once("error", () => stop("process_error"));
    child.stdin.on("error", () => stop("process_error"));
    child.stdout.on("error", () => stop("process_error"));
    child.stderr.on("error", () => stop("process_error"));
    child.once("exit", (code, signal) => {
      exitCode = code;
      terminationSignal = signal;
      // Also clean up children which outlive a normally exiting root process.
      terminate();
    });
    child.once("close", (code, signal) => {
      exitCode = code;
      terminationSignal = signal;
      closed = true;
      clearTimeout(timeout);
      options.signal?.removeEventListener("abort", abort);
      if (escalated) finish();
      else terminate();
      // No process group exists after a normal, descendant-free exit.
      if (!escalation) finish();
    });
    const account = (chunk: Buffer): boolean => {
      bytes += chunk.length;
      if (bytes > 1_048_576) stop("output_limit");
      return !stopReason;
    };
    child.stdout.on("data", (chunk: Buffer) => {
      if (!account(chunk)) return;
      try {
        options.onStdout(chunk);
      } catch {
        stop("invalid_events");
      }
    });
    // Drain separately; never parse, retain or return stderr (it may contain secrets).
    child.stderr.on("data", (chunk: Buffer) => {
      account(chunk);
    });
    if (options.signal?.aborted) abort();
    if (!stopReason) child.stdin.end(options.input);
  });
}

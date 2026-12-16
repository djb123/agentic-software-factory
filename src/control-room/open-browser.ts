import { spawn } from "node:child_process";

export function openBrowser(origin: string, signal: AbortSignal) {
  if (process.platform !== "darwin" || signal.aborted) return Promise.resolve();
  // This helper may hand off to an existing browser. It never owns the browser.
  // Do not resolve an arbitrary opener from PATH or forward project secrets.
  return new Promise<void>((resolve) => {
    const child = spawn("/usr/bin/open", [origin], {
      cwd: "/",
      env: { PATH: "/usr/bin:/bin", LANG: "C" },
      shell: false,
      stdio: "ignore",
    });
    let force: NodeJS.Timeout | undefined;
    const stop = () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      child.kill("SIGKILL");
    };
    const timeout = setTimeout(() => {
      stop();
      // Do not wait indefinitely for a killed helper to report its exit.
      child.unref();
      done();
    }, 3000);
    const done = () => {
      clearTimeout(timeout);
      clearTimeout(force);
      signal.removeEventListener("abort", onAbort);
      resolve();
    };
    const onAbort = () => {
      stop();
      force = setTimeout(() => {
        child.unref();
        done();
      }, 200);
    };
    signal.addEventListener("abort", onAbort, { once: true });
    child.once("error", done);
    child.once("close", done);
  }).catch(() => {
    // The manual-open instructions are already visible.
  });
}

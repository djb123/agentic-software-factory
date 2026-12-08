import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { runProcess } from "../../src/codex/process.ts";

function exists(pid: number): boolean | undefined {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ESRCH"
      ? false
      : undefined;
  }
}

/** Only known synthetic children; all self-exit within 1500 ms. No process listing. */
export async function evaluateLifecycle(
  codex: string,
  cwd: string,
  scratch: string,
  env: NodeJS.ProcessEnv,
) {
  const rows = [];
  let cleanupConfirmed = true;
  for (const mode of ["exit", "cancel", "timeout", "detached-exit"] as const) {
    const heartbeat = join(scratch, `${mode}-heartbeat`);
    const childCode = `const fs=require("node:fs"); let n=0; const tick=()=>fs.writeFileSync(${JSON.stringify(heartbeat)},String(++n)); tick(); setInterval(tick,25); setTimeout(()=>process.exit(0),1500);`;
    const rootCode = `const fs=require("node:fs"); const c=require("node:child_process").spawn(process.execPath,["-e",${JSON.stringify(childCode)}],{detached:${mode === "detached-exit"},stdio:"ignore",env:process.env}); c.unref(); const t=setInterval(()=>{ if(fs.existsSync(${JSON.stringify(heartbeat)})){clearInterval(t); console.log(JSON.stringify({root:process.pid,child:c.pid})); ${mode === "exit" || mode === "detached-exit" ? "process.exit(0);" : ""} } },10); setTimeout(()=>process.exit(0),2500);`;
    const controller = new AbortController();
    let output = "";
    const result = await runProcess({
      executable: codex,
      args: [
        "sandbox",
        "--permission-profile",
        "builder",
        "-C",
        cwd,
        "--",
        process.execPath,
        "-e",
        rootCode,
      ],
      cwd,
      env,
      input: "",
      timeoutMs: mode === "timeout" ? 800 : 4000,
      signal: controller.signal,
      onStdout(chunk) {
        output += chunk.toString("utf8");
        if (output.length > 512) throw new Error();
        if (mode === "cancel" && output.includes("\n")) controller.abort();
      },
    });
    let rootGone = false;
    let descendantGone = false;
    let survivorObserved = false;
    let ownedCleanup = false;
    try {
      const ids: unknown = JSON.parse(output);
      if (
        !ids ||
        typeof ids !== "object" ||
        !("root" in ids) ||
        !("child" in ids) ||
        !Number.isSafeInteger(ids.root) ||
        !Number.isSafeInteger(ids.child) ||
        Number(ids.root) < 2 ||
        Number(ids.child) < 2
      )
        throw new Error();
      rootGone = exists(Number(ids.root)) === false;
      descendantGone = exists(Number(ids.child)) === false;
      const before = await readFile(heartbeat, "utf8");
      await delay(100);
      const after = await readFile(heartbeat, "utf8");
      survivorObserved = exists(Number(ids.child)) === true && before !== after;
      // A signal acknowledgement is never used as cleanup confirmation.
      for (
        let attempt = 0;
        attempt < 30 && exists(Number(ids.child)) !== false;
        attempt++
      )
        await delay(100);
      ownedCleanup =
        exists(Number(ids.child)) === false &&
        exists(Number(ids.root)) === false;
    } catch {
      /* Missing PID/witness evidence is unverified, never success. */
    }
    const terminalVerified =
      mode === "cancel"
        ? result.stopReason === "cancelled"
        : mode === "timeout"
          ? result.stopReason === "timeout"
          : result.exitCode === 0 && !result.stopReason;
    const status = survivorObserved
      ? "failed"
      : rootGone && descendantGone && terminalVerified
        ? "verified"
        : "unverified";
    rows.push({
      mode,
      terminalVerified,
      rootGone,
      descendantGone,
      survivorObserved,
      status,
      ownedCleanup,
    });
    cleanupConfirmed &&= ownedCleanup;
    if (status !== "verified") break;
  }
  return { rows, cleanupConfirmed };
}

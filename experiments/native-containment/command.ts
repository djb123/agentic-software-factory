import { runProcess } from "../../src/codex/process.ts";
import type { Probe } from "./preflight.ts";

/** Explicit environment only; bounded output, time and owned POSIX process group. */
export async function command(
  executable: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  signal?: AbortSignal,
  timeoutMs = 5_000,
): Promise<Probe> {
  let output = "";
  const result = await runProcess({
    executable,
    args,
    cwd,
    env,
    input: "",
    timeoutMs,
    ...(signal ? { signal } : {}),
    onStdout(chunk) {
      if (Buffer.byteLength(output) + chunk.length > 16_384)
        throw new Error("Probe output limit.");
      output += chunk.toString("utf8");
    },
  });
  return {
    exitCode: result.exitCode,
    complete: !result.stopReason && !result.terminationSignal,
    output,
  };
}

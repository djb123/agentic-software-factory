import { constants } from "node:fs";
import { mkdtemp, open, realpath, rm, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { performance } from "node:perf_hooks";
import { Ajv } from "ajv";
import { EventStream } from "./events.ts";
import { runProcess } from "./process.ts";
import type {
  ExecuteOptions,
  ExecutionEvent,
  ExecutionMetrics,
  ExecutionResult,
} from "./types.js";

const failures = {
  invalid_input:
    "Use an absolute authorized directory, a nonempty prompt up to 64 KiB, a trusted draft-07 schema up to 64 KiB and a timeout from 1 to 120000 ms.",
  unsupported_platform:
    "Process-tree cleanup requires POSIX process groups; Windows execution is not supported by this spike.",
  setup_failed:
    "Cannot prepare the execution. Check the working directory, schema and repository write permissions.",
  process_error:
    "Cannot run Codex. Check the executable, CLI compatibility and existing ChatGPT login locally.",
  process_exit:
    "Codex exited unsuccessfully. Check CLI compatibility, account access and authentication locally; raw diagnostics are intentionally withheld.",
  timeout:
    "Execution exceeded its deadline and process-group termination was requested.",
  cancelled:
    "Execution was cancelled and process-group termination was requested.",
  output_limit: "Execution exceeded the 1 MiB combined stdout/stderr limit.",
  invalid_events:
    "Codex emitted malformed UTF-8/JSONL, an invalid recognized event, a record over 64 KiB or more than 2048 events; check CLI event compatibility.",
  agent_failed:
    "Codex reported an execution failure. Inspect the account and task locally without sharing raw traces.",
  incomplete_turn:
    "Codex did not report a completed turn; a zero exit code is insufficient.",
  invalid_response:
    "Final response is missing, exceeds 64 KiB, is not a regular file, is malformed JSON or does not match the supplied schema.",
  cleanup_failed:
    "Execution cleanup could not be confirmed. Inspect local processes and ignored execution directories before another run.",
} as const;
type FailureCode = keyof typeof failures;

/** CLI adapter only; authorization and containment of workingDirectory belong to the caller. */
export async function executeCodex(
  options: ExecuteOptions,
): Promise<ExecutionResult> {
  const started = performance.now();
  let directory: string | undefined;
  const metrics: ExecutionMetrics = {
    exitCode: null,
    terminationSignal: null,
    durationMs: 0,
    events: [],
  };
  const fail = (
    code: FailureCode,
    status: "failed" | "timeout" | "cancelled" | "invalid_response" = "failed",
  ): ExecutionResult => ({
    ...metrics,
    status,
    failure: { code, message: failures[code] },
  });

  async function execute(): Promise<ExecutionResult> {
    if (process.platform === "win32") return fail("unsupported_platform");
    if (
      !isAbsolute(options.workingDirectory) ||
      !options.prompt.trim() ||
      Buffer.byteLength(options.prompt) > 65_536 ||
      !Number.isInteger(options.timeoutMs) ||
      options.timeoutMs < 1 ||
      options.timeoutMs > 120_000
    ) {
      return fail("invalid_input");
    }
    const schemaText = JSON.stringify(options.outputSchema);
    if (Buffer.byteLength(schemaText) > 65_536) return fail("invalid_input");
    // Only trusted application schemas: compilation is not a hostile-schema sandbox.
    const validate = new Ajv({ strict: true }).compile(options.outputSchema);
    if (options.signal?.aborted) return fail("cancelled", "cancelled");
    const cwd = await realpath(options.workingDirectory);
    directory = await mkdtemp(join(cwd, ".codex-spike-"));
    const schemaPath = join(directory, "schema.json");
    const responsePath = join(directory, "response.json");
    await writeFile(schemaPath, schemaText, { mode: 0o600, flag: "wx" });
    let completed = false;
    let failed = false;
    const stream = new EventStream((event: ExecutionEvent) => {
      if (metrics.events.length >= 2048) throw new Error("Event count limit.");
      metrics.events.push(event);
      if (event.type === "thread.started") metrics.threadId = event.threadId;
      if (event.type === "turn.completed") {
        completed = true;
        if (event.usage) metrics.usage = event.usage;
      }
      if (event.type === "turn.failed" || event.type === "error") failed = true;
    });
    // Inherit only runtime/auth-location essentials, never API keys or arbitrary secrets.
    const env: NodeJS.ProcessEnv = {};
    for (const key of [
      "PATH",
      "HOME",
      "USER",
      "LOGNAME",
      "TMPDIR",
      "CODEX_HOME",
    ]) {
      if (process.env[key] !== undefined) env[key] = process.env[key];
    }
    // Artifact preparation awaited filesystem work; cancellation may have arrived.
    if (options.signal?.aborted) return fail("cancelled", "cancelled");
    const result = await runProcess({
      executable: options.executable ?? "codex",
      args: [
        "--ask-for-approval",
        "never",
        "exec",
        "--ignore-user-config",
        "--ephemeral",
        "--sandbox",
        "read-only",
        "--config",
        'forced_login_method="chatgpt"',
        "--config",
        'model_provider="openai"',
        "--config",
        'shell_environment_policy.inherit="none"',
        "--json",
        "--color",
        "never",
        "--cd",
        cwd,
        "--output-schema",
        schemaPath,
        "--output-last-message",
        responsePath,
        "-",
      ],
      cwd,
      input: options.prompt,
      env,
      timeoutMs: options.timeoutMs,
      ...(options.signal ? { signal: options.signal } : {}),
      onStdout: (chunk) => stream.push(chunk),
    });
    metrics.exitCode = result.exitCode;
    metrics.terminationSignal = result.terminationSignal;
    if (result.stopReason) {
      return fail(
        result.stopReason,
        result.stopReason === "timeout" || result.stopReason === "cancelled"
          ? result.stopReason
          : "failed",
      );
    }
    if (result.exitCode !== 0 || result.terminationSignal)
      return fail("process_exit");
    try {
      stream.finish();
    } catch {
      return fail("invalid_events");
    }
    if (failed) return fail("agent_failed");
    if (!completed) return fail("incomplete_turn");
    try {
      // Do not follow a malicious artifact symlink or block opening a FIFO.
      const file = await open(
        responsePath,
        constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
      );
      try {
        const stat = await file.stat();
        if (!stat.isFile() || stat.size > 65_536)
          return fail("invalid_response", "invalid_response");
        const buffer = Buffer.alloc(65_537);
        const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
        if (bytesRead > 65_536)
          return fail("invalid_response", "invalid_response");
        const response: unknown = JSON.parse(
          buffer.subarray(0, bytesRead).toString("utf8"),
        );
        if (!validate(response))
          return fail("invalid_response", "invalid_response");
        return { ...metrics, status: "success", response };
      } finally {
        await file.close();
      }
    } catch {
      return fail("invalid_response", "invalid_response");
    }
  }

  let result: ExecutionResult;
  try {
    result = await execute();
  } catch {
    result = fail("setup_failed");
  } finally {
    if (directory) {
      try {
        await rm(directory, { recursive: true, force: true });
      } catch {
        result = fail("cleanup_failed");
      }
    }
  }
  result.durationMs = Math.round(performance.now() - started);
  return result;
}

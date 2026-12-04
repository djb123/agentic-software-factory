import { fileURLToPath } from "node:url";
import { executeCodex } from "./execute.ts";

// Explicit live entry point. Never imported by automated tests or normal startup.
const result = await executeCodex({
  workingDirectory: fileURLToPath(new URL("../../", import.meta.url)),
  prompt:
    "Read only tests/fixtures/codex-metadata.json in the working repository. Return its packageName, version and nodeVersion exactly using the supplied schema. Do not explore other files or directories, use network tools, modify anything, delegate work or execute any other task.",
  outputSchema: {
    type: "object",
    properties: {
      packageName: { type: "string" },
      version: { type: "string" },
      nodeVersion: { type: "string" },
    },
    required: ["packageName", "version", "nodeVersion"],
    additionalProperties: false,
  },
  timeoutMs: 120_000,
});
// Whitelist summary fields: raw events, commands and stderr must not be logged.
console.log(
  JSON.stringify(
    {
      status: result.status,
      durationMs: result.durationMs,
      threadId: result.threadId,
      exitCode: result.exitCode,
      terminationSignal: result.terminationSignal,
      usage: result.usage,
      ...(result.status === "success"
        ? { response: result.response }
        : { failure: result.failure }),
    },
    null,
    2,
  ),
);
process.exitCode = result.status === "success" ? 0 : 1;

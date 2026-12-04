import { getEventListeners } from "node:events";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, test } from "vitest";
import { executeCodex } from "../src/codex/execute.js";
import type { ExecuteOptions, ExecutionResult } from "../src/codex/types.js";

const roots: string[] = [];
const executable = fileURLToPath(
  new URL("./fixtures/simulated-codex.ts", import.meta.url),
);
const schema = {
  type: "object",
  properties: { answer: { type: "string" } },
  required: ["answer"],
  additionalProperties: false,
};
async function options(prompt = "success"): Promise<ExecuteOptions> {
  const workingDirectory = await mkdtemp(
    join(process.cwd(), ".codex-spike-test-"),
  );
  roots.push(workingDirectory);
  return {
    prompt,
    workingDirectory,
    outputSchema: schema,
    timeoutMs: 3000,
    executable,
  };
}
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});
async function clean(root: string): Promise<void> {
  expect(
    (await readdir(root)).filter((name) => name.startsWith(".codex-spike-")),
  ).toEqual([]);
}
function failure(
  result: ExecutionResult,
  code: string,
  status = "failed",
): void {
  expect(result).toMatchObject({ status, failure: { code } });
  if (result.status !== "success")
    expect(result.failure.message).not.toContain("SENSITIVE");
}

test("captures validated response, metadata and usage, with secret env excluded", async () => {
  const input = await options();
  const controller = new AbortController();
  process.env.SPIKE_SECRET = "synthetic secret";
  let result: ExecutionResult;
  try {
    result = await executeCodex({ ...input, signal: controller.signal });
  } finally {
    delete process.env.SPIKE_SECRET;
  }
  expect(result).toMatchObject({
    status: "success",
    response: { answer: "fixture" },
    threadId: "synthetic-thread",
    exitCode: 0,
    terminationSignal: null,
    usage: { inputTokens: 12, cachedInputTokens: 3, outputTokens: 4 },
  });
  expect(result.durationMs).toBeGreaterThan(0);
  expect(result.events).toContainEqual(
    expect.objectContaining({
      type: "item.completed",
      item: expect.objectContaining({
        type: "command_execution",
        exitCode: 0,
        output: "synthetic output",
      }),
    }),
  );
  expect(result.events).toContainEqual(
    expect.objectContaining({
      type: "item.completed",
      item: expect.objectContaining({ type: "agent_message" }),
    }),
  );
  expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
  await clean(input.workingDirectory);
});

test("usage can be absent without inventing zero counts", async () => {
  const result = await executeCodex(await options("no-usage"));
  expect(result.status).toBe("success");
  expect(result.usage).toBeUndefined();
});

test.each([
  "missing",
  "invalid-json",
  "invalid-schema",
  "extra-property",
  "oversized",
  "symlink",
])("rejects %s response and removes artifacts", async (mode) => {
  const input = await options(mode);
  failure(await executeCodex(input), "invalid_response", "invalid_response");
  await clean(input.workingDirectory);
});

test.each([
  ["malformed", "invalid_events"],
  ["invalid-utf8", "invalid_events"],
  ["bad-event", "invalid_events"],
  ["truncated-event", "invalid_events"],
  ["too-many-events", "invalid_events"],
  ["flood", "output_limit"],
  ["stderr-flood", "output_limit"],
  ["failed-turn", "agent_failed"],
  ["error-event", "agent_failed"],
  ["no-completion", "incomplete_turn"],
  ["nonzero", "process_exit"],
])("reports %s safely and cleans up", async (mode, code) => {
  const input = await options(mode);
  const result = await executeCodex(input);
  failure(result, code);
  if (mode === "nonzero") expect(result.exitCode).toBe(7);
  await clean(input.workingDirectory);
});

test("spawn failure has actionable sanitized error and no artifacts", async () => {
  const input = await options();
  failure(
    await executeCodex({
      ...input,
      executable: join(input.workingDirectory, "missing-binary"),
    }),
    "process_error",
  );
  await clean(input.workingDirectory);
});

test("rejects invalid timeout and schema before launch", async () => {
  const input = await options();
  failure(
    await executeCodex({ ...input, timeoutMs: 120_001 }),
    "invalid_input",
  );
  failure(
    await executeCodex({ ...input, outputSchema: { type: "imaginary" } }),
    "setup_failed",
  );
  failure(
    await executeCodex({ ...input, workingDirectory: "relative" }),
    "invalid_input",
  );
  await clean(input.workingDirectory);
});

test("pre-cancellation avoids spawning and removes listeners", async () => {
  const input = await options();
  const controller = new AbortController();
  controller.abort("SENSITIVE abort reason");
  failure(
    await executeCodex({ ...input, signal: controller.signal }),
    "cancelled",
    "cancelled",
  );
  expect(await readdir(input.workingDirectory)).toEqual([]);
  expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
});

async function waitForPids(root: string): Promise<number[]> {
  for (let attempt = 0; attempt < 200; attempt++) {
    try {
      return JSON.parse(
        await readFile(join(root, "pids.json"), "utf8"),
      ) as number[];
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
  throw new Error("Simulated process did not become ready.");
}
async function expectDead(pids: number[]): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    const alive = pids.filter((pid) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    });
    if (!alive.length) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("Simulated descendant survived cleanup.");
}

test("timeout escalates termination for a resistant root and descendants", async () => {
  const input = await options("tree");
  const pending = executeCodex({ ...input, timeoutMs: 800 });
  const pids = await waitForPids(input.workingDirectory);
  const result = await pending;
  failure(result, "timeout", "timeout");
  expect(result.terminationSignal).toBe("SIGKILL");
  expect(result.durationMs).toBeLessThan(2300);
  await expectDead(pids);
  await clean(input.workingDirectory);
});

test("cancellation wins once, kills descendants and removes its listener", async () => {
  const input = await options("tree");
  const controller = new AbortController();
  const pending = executeCodex({ ...input, signal: controller.signal });
  const pids = await waitForPids(input.workingDirectory);
  controller.abort("SENSITIVE abort reason");
  controller.abort();
  const result = await pending;
  failure(result, "cancelled", "cancelled");
  expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
  await expectDead(pids);
  await clean(input.workingDirectory);
});

test("cleans descendants even after their parent exits successfully", async () => {
  const input = await options("parent-exits");
  const result = await executeCodex(input);
  expect(result.status).toBe("success");
  await expectDead(await waitForPids(input.workingDirectory));
  await clean(input.workingDirectory);
});

test("execution artifacts use different paths across runs", async () => {
  const input = await options();
  await executeCodex(input);
  const first = await readFile(
    join(input.workingDirectory, "artifact-path.txt"),
    "utf8",
  );
  await executeCodex(input);
  const second = await readFile(
    join(input.workingDirectory, "artifact-path.txt"),
    "utf8",
  );
  expect(first).not.toBe(second);
  await clean(input.workingDirectory);
});

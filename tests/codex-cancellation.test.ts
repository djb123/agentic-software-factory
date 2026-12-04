import { spawn } from "node:child_process";
import { getEventListeners } from "node:events";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { executeCodex } from "../src/codex/execute.js";
import { runProcess } from "../src/codex/process.js";

// A launch is a regression even if the child is killed before its first instruction.
vi.mock("node:child_process", () => ({
  spawn: vi.fn(() => {
    throw new Error("Unexpected process launch.");
  }),
}));
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, writeFile: vi.fn(actual.writeFile) };
});
vi.mock("../src/codex/process.js", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../src/codex/process.js")>();
  return { ...actual, runProcess: vi.fn(actual.runProcess) };
});
afterEach(() => {
  vi.clearAllMocks();
});

test("the runner never spawns for an already-aborted signal", async () => {
  const controller = new AbortController();
  controller.abort();
  const result = await runProcess({
    executable: process.execPath,
    args: [],
    cwd: process.cwd(),
    input: "",
    env: {},
    timeoutMs: 1000,
    signal: controller.signal,
    onStdout: () => {},
  });
  expect(result).toEqual({
    exitCode: null,
    terminationSignal: null,
    stopReason: "cancelled",
  });
  expect(spawn).not.toHaveBeenCalled();
  expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
});

test("cancellation during schema artifact preparation skips the runner and cleans artifacts", async () => {
  const root = await mkdtemp(join(process.cwd(), ".codex-spike-test-"));
  const controller = new AbortController();
  const actual =
    await vi.importActual<typeof import("node:fs/promises")>(
      "node:fs/promises",
    );
  vi.mocked(writeFile).mockImplementationOnce(async (...args) => {
    await actual.writeFile(...args);
    controller.abort("Synthetic pre-launch cancellation.");
  });
  try {
    const result = await executeCodex({
      prompt: "Must not execute.",
      workingDirectory: root,
      outputSchema: { type: "object" },
      timeoutMs: 1000,
      signal: controller.signal,
    });
    expect(writeFile).toHaveBeenCalledOnce();
    expect(controller.signal.aborted).toBe(true);
    expect(result).toMatchObject({
      status: "cancelled",
      exitCode: null,
      terminationSignal: null,
      failure: { code: "cancelled" },
    });
    expect(runProcess).not.toHaveBeenCalled();
    expect(spawn).not.toHaveBeenCalled();
    expect(await readdir(root)).toEqual([]);
    expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

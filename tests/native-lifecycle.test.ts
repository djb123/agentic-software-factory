import { readFile } from "node:fs/promises";
import { afterEach, expect, test, vi } from "vitest";
import { runProcess } from "../src/codex/process.ts";
import {
  classifyLifecycle,
  evaluateLifecycle,
} from "../experiments/native-containment/lifecycle.ts";
import type { LifecycleEvidence } from "../experiments/native-containment/lifecycle.ts";

vi.mock("node:fs/promises", () => ({ readFile: vi.fn() }));
vi.mock("../src/codex/process.ts", () => ({ runProcess: vi.fn() }));
afterEach(() => vi.restoreAllMocks());

const complete: LifecycleEvidence = {
  observationComplete: true,
  terminalVerified: true,
  rootGone: true,
  descendantGone: true,
  survivorObserved: false,
  ownedCleanup: true,
};

test("observer failure after both absence flags are true remains unverified", async () => {
  vi.mocked(runProcess).mockImplementation(async (options) => {
    options.onStdout(Buffer.from('{"root":111,"child":222}\n'));
    return { exitCode: 0, terminationSignal: null };
  });
  const kill = vi.spyOn(process, "kill").mockImplementation(() => {
    throw Object.assign(new Error(), { code: "ESRCH" });
  });
  vi.mocked(readFile).mockRejectedValue(
    new Error("synthetic observer failure"),
  );
  const result = await evaluateLifecycle(
    "/fixture/codex",
    "/fixture/workspace",
    "/fixture/scratch",
    {},
  );
  expect(result.rows).toHaveLength(1);
  expect(result.rows[0]).toMatchObject({
    rootGone: true,
    descendantGone: true,
    terminalVerified: true,
    observationComplete: false,
    ownedCleanup: false,
    status: "unverified",
  });
  expect(kill).toHaveBeenCalledTimes(2);
  expect(result.cleanupConfirmed).toBe(false);
  expect(classifyLifecycle({ ...complete, observationComplete: false })).toBe(
    "unverified",
  );
});

test("unconfirmed owned cleanup cannot be verified despite complete other observations", () => {
  expect(classifyLifecycle({ ...complete, ownedCleanup: false })).toBe(
    "unverified",
  );
});

test("complete successful observation with confirmed terminal behavior, absence and cleanup is verified", () => {
  expect(classifyLifecycle(complete)).toBe("verified");
});

test("positive survivor evidence remains failed even when later observation and cleanup are incomplete", () => {
  expect(
    classifyLifecycle({
      observationComplete: false,
      terminalVerified: false,
      rootGone: true,
      descendantGone: false,
      survivorObserved: true,
      ownedCleanup: false,
    }),
  ).toBe("failed");
});

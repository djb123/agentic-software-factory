import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { verifyDemoResult } from "../src/codex/demo-result.js";
import type { ExecutionResult } from "../src/codex/types.js";

const expected = JSON.parse(
  readFileSync(
    new URL("./fixtures/codex-metadata.json", import.meta.url),
    "utf8",
  ),
) as Record<string, string>;
function success(response: unknown): ExecutionResult {
  return {
    status: "success",
    response,
    exitCode: 0,
    terminationSignal: null,
    durationMs: 10,
    events: [],
    threadId: "synthetic",
    usage: { inputTokens: 1, outputTokens: 1 },
  };
}

test("demo succeeds when the response equals the independently loaded fixture", () => {
  const result = success({ ...expected });
  expect(verifyDemoResult(result, expected)).toBe(result);
});

test("demo comparison ignores JSON object property order", () => {
  expect(
    verifyDemoResult(
      success(Object.fromEntries(Object.entries(expected).reverse())),
      expected,
    ).status,
  ).toBe("success");
});

test.each(["packageName", "version", "nodeVersion"])(
  "schema-valid but incorrect %s cannot produce demo success",
  (field) => {
    const result = verifyDemoResult(
      success({ ...expected, [field]: "incorrect" }),
      expected,
    );
    expect(result).toMatchObject({
      status: "invalid_response",
      failure: { code: "fixture_mismatch" },
      exitCode: 0,
      durationMs: 10,
      threadId: "synthetic",
      usage: { inputTokens: 1, outputTokens: 1 },
    });
    expect(result).not.toHaveProperty("response");
    if (result.status !== "success")
      expect(result.failure.message).not.toContain("incorrect");
  },
);

test("demo preserves an unsuccessful execution result", () => {
  const result: ExecutionResult = {
    status: "cancelled",
    exitCode: null,
    terminationSignal: null,
    durationMs: 1,
    events: [],
    failure: { code: "cancelled", message: "Synthetic cancellation." },
  };
  expect(verifyDemoResult(result, expected)).toBe(result);
});

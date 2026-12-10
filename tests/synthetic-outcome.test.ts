import { describe, expect, it } from "vitest";
import { isAttemptOutcome, isTokenUsage } from "../src/index.js";
import { attemptOutcome, storyEvents } from "./fixtures/synthetic-plan.js";

describe("normalized usage", () => {
  it.each([
    { input: null, cachedInput: null, output: null },
    { input: 0, cachedInput: 0, output: 0 },
    { input: 10, cachedInput: 10, output: 5 },
    { input: 10, cachedInput: null, output: 0 },
    { input: null, cachedInput: 5, output: 2 },
  ])(
    "preserves available and unavailable counts without aggregating cached input (%j)",
    (usage) => {
      expect(isTokenUsage(usage)).toBe(true);
    },
  );

  it.each(
    [
      null,
      {},
      { input: 0, cachedInput: null },
      { input: 0, cachedInput: 1, output: 0 },
      { input: 10, cachedInput: 11, output: null },
      { input: -1, cachedInput: null, output: 0 },
      { input: null, cachedInput: 0.25, output: 0 },
      { input: NaN, cachedInput: null, output: 0 },
      { input: null, cachedInput: null, output: Infinity },
      { input: Number.MAX_SAFE_INTEGER + 1, cachedInput: null, output: 0 },
      { input: "10", cachedInput: null, output: 0 },
      { input: 10, cachedInput: null, output: 0, estimatedCost: 1 },
    ].map((value) => ({ value })),
  )("rejects incomplete or invalid usage ($#)", ({ value }) => {
    expect(isTokenUsage(value)).toBe(false);
  });
});

describe("attempt outcomes and synthetic story events", () => {
  it.each(["succeeded", "failed", "blocked", "timed-out", "cancelled"])(
    "accepts explicit terminal status %s",
    (status) => {
      expect(isAttemptOutcome({ ...attemptOutcome, status })).toBe(true);
    },
  );

  it.each([
    { schemaVersion: 0 },
    { runId: "" },
    { assignmentId: "contains whitespace" },
    { attempt: 0 },
    { attempt: 1.5 },
    { status: "running" },
    { usage: null },
    { usage: undefined },
    { findings: [{ severity: "unknown", code: "issue" }] },
    { findings: [{ severity: "info", code: "raw provider output" }] },
    { findings: [{ severity: "info", code: "issue", raw: "not allowed" }] },
    {
      evidence: [
        {
          responsibilityId: "qa",
          evidenceId: "acceptance-results",
          artifacts: [],
        },
      ],
    },
    {
      evidence: [
        {
          responsibilityId: "qa",
          evidenceId: "acceptance-results",
          artifacts: [
            { id: "report", version: "1" },
            { id: "report", version: "2" },
          ],
        },
      ],
    },
    { evidence: [...attemptOutcome.evidence, ...attemptOutcome.evidence] },
  ])(
    "rejects malformed identity, normalized metadata or evidence (%j)",
    (change) => {
      expect(isAttemptOutcome({ ...attemptOutcome, ...change })).toBe(false);
    },
  );

  it("illustrates a serializable lifecycle that stops at human review", () => {
    const decoded: unknown = JSON.parse(JSON.stringify(storyEvents));
    expect(decoded).toEqual(storyEvents);
    const finishedAttempt = storyEvents.find(
      (event) => event.type === "attempt.finished",
    );
    expect(isAttemptOutcome(finishedAttempt?.outcome)).toBe(true);
    expect(finishedAttempt?.outcome.usage).toEqual({
      input: 100,
      cachedInput: 40,
      output: null,
    });
    expect(storyEvents.at(-1)).toMatchObject({
      type: "story.finished",
      status: "ready-for-human-review",
    });
  });
});

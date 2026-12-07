import { getEventListeners } from "node:events";
import { expect, test } from "vitest";
import type {
  AgentRequest,
  AgentRole,
  ExecutionEvent,
  PrimaryOutcome,
} from "../shared/contracts.js";
import { roles } from "../shared/contracts.js";
import {
  Barrier,
  createFixtureRig,
  knownUsage,
  ManualClock,
  syntheticFailure,
  syntheticIssue,
  syntheticResponse,
  unavailableUsage,
} from "../shared/fixtures.js";
import { summarizeUsage } from "../shared/metrics.js";
import { validation } from "../shared/validation.js";
import { assertEventEnvelope, exercise } from "./harness.js";
import { scenarios } from "./scenarios.js";

const signal = (): AbortSignal => new AbortController().signal;
function request(role: AgentRole = "specification", attempt = 1): AgentRequest {
  return {
    runId: "fixture-test",
    operationId: `${role}:0`,
    role,
    attempt,
    revision: 0,
    issue: syntheticIssue,
    specification: null,
    implementation: null,
    feedback: [],
  };
}
test("every mandatory scenario has a concrete reusable case; none registers a candidate", () => {
  expect(
    [...new Set(scenarios.map((s) => s.id))].sort((a, b) => a - b),
  ).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
  expect(new Set(scenarios.map((s) => s.name)).size).toBe(scenarios.length);
});
test.each(roles)(
  "validates independent %s response and rejects extra keys or a mismatched role",
  (role) => {
    const value = syntheticResponse(role);
    expect(validation.response(role, value)).toEqual({ ok: true, value });
    expect(validation.response(role, { ...value, surprise: true }).ok).toBe(
      false,
    );
    expect(
      validation.response(role, { ...value, role: "unrecognized" }).ok,
    ).toBe(false);
  },
);
test.each([
  null,
  {},
  { ...syntheticIssue, kind: "unapproved" },
  { ...syntheticIssue, acceptanceCriteria: [] },
  { ...syntheticIssue, title: "x".repeat(1_025) },
])("rejects invalid synthetic issue %#", (input) => {
  expect(validation.issue(input)).toMatchObject({
    ok: false,
    failure: { code: "invalid_input", retryable: false },
  });
});
test("validates issue, review finding severity and bounded response values", () => {
  expect(validation.issue(syntheticIssue)).toEqual({
    ok: true,
    value: syntheticIssue,
  });
  for (const severity of ["major", "blocker", "minor", "info"])
    expect(
      validation.response("qa", {
        role: "qa",
        summary: "Review",
        findings: [{ severity, message: "Finding" }],
      }).ok,
    ).toBe(true);
  expect(
    validation.response("qa", {
      role: "qa",
      summary: "Review",
      findings: [{ severity: "unknown", message: "Finding" }],
    }).ok,
  ).toBe(false);
  expect(
    validation.response("specification", {
      ...syntheticResponse("specification"),
      summary: " ",
    }).ok,
  ).toBe(false);
});
test("manual clock is monotonic, cancellation aware and removes listeners", async () => {
  const clock = new ManualClock(),
    controller = new AbortController();
  let completed = false;
  const pending = clock.sleep(10, controller.signal).then(() => {
    completed = true;
  });
  clock.advanceTo(9);
  await Promise.resolve();
  expect(completed).toBe(false);
  clock.advanceTo(10);
  await pending;
  expect(completed).toBe(true);
  expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
  const cancelled = clock.sleep(20, controller.signal);
  controller.abort();
  await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
  expect(clock.pending).toBe(0);
  expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
  await expect(clock.sleep(1, controller.signal)).rejects.toMatchObject({
    name: "AbortError",
  });
  await expect(clock.sleep(-1, signal())).rejects.toThrow(
    "Invalid clock delay",
  );
  expect(() => clock.advanceTo(5)).toThrow("monotonically");
});
test("barrier independently observes simultaneous calls and sibling cancellation", async () => {
  const barrier = new Barrier();
  const rig = createFixtureRig({ reviewBarrier: barrier });
  const controller = new AbortController();
  const a = rig.dependencies.agents.execute(request("code-review"), signal());
  const b = rig.dependencies.agents.execute(request("qa"), controller.signal);
  expect(barrier.pending).toBe(2);
  expect(rig.maxReviews).toBe(2);
  controller.abort();
  await expect(b).resolves.toMatchObject({
    status: "cancelled",
    usage: unavailableUsage,
  });
  expect(barrier.pending).toBe(1);
  barrier.open();
  await expect(a).resolves.toMatchObject({ status: "response" });
  expect(rig.active).toBe(0);
  expect(barrier.pending).toBe(0);
  expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
  expect(rig.observations.map((o) => o.kind)).toEqual([
    "invoked",
    "invoked",
    "cancelled",
    "settled",
    "settled",
  ]);
});
test("agent scripts expose controlled outcomes without performing retries or validation", async () => {
  const transient = syntheticFailure("specification", "transient");
  const permanent = syntheticFailure("specification");
  const rig = createFixtureRig({
    agents: {
      specification: [
        { kind: "failure", failure: transient },
        { kind: "failure", failure: permanent },
        { kind: "value", value: "invalid", usage: unavailableUsage },
        { kind: "throw" },
      ],
    },
  });
  await expect(
    rig.dependencies.agents.execute(request(), signal()),
  ).resolves.toEqual({
    status: "failed",
    failure: transient,
    usage: knownUsage,
  });
  expect(rig.count("specification")).toBe(1);
  await expect(
    rig.dependencies.agents.execute(request(), signal()),
  ).resolves.toMatchObject({ status: "failed", failure: permanent });
  await expect(
    rig.dependencies.agents.execute(request(), signal()),
  ).resolves.toMatchObject({
    status: "response",
    response: "invalid",
    usage: unavailableUsage,
  });
  await expect(
    rig.dependencies.agents.execute(request(), signal()),
  ).rejects.toThrow("UNTRUSTED_SYNTHETIC_EXCEPTION");
  expect(rig.count("specification")).toBe(4);
  expect(rig.active).toBe(0);
  expect(rig.observations.filter((o) => o.kind === "settled")).toHaveLength(4);
});
test("delayed execution can complete or be cancelled; fixtures do not impose timeouts", async () => {
  const rig = createFixtureRig({
    agents: {
      builder: [
        { kind: "value", value: syntheticResponse("builder"), delayMs: 500 },
      ],
    },
  });
  const controller = new AbortController();
  const pending = rig.dependencies.agents.execute(
    request("builder"),
    controller.signal,
  );
  rig.clock.advanceTo(100);
  expect(rig.active).toBe(1);
  rig.clock.advanceTo(500);
  await expect(pending).resolves.toMatchObject({ status: "response" });
  const cancelledRig = createFixtureRig({
    agents: { builder: [{ kind: "value", value: null, delayMs: 500 }] },
  });
  const cancelled = cancelledRig.dependencies.agents.execute(
    request("builder"),
    controller.signal,
  );
  controller.abort();
  await expect(cancelled).resolves.toMatchObject({ status: "cancelled" });
  expect(cancelledRig.clock.pending).toBe(0);
});
test("resource instrumentation detects ownership, release failures and duplicate release", async () => {
  const rig = createFixtureRig();
  const acquired = await rig.dependencies.resources.acquire(signal());
  expect(acquired.ok).toBe(true);
  if (!acquired.ok) throw new Error("Fixture acquisition failed");
  expect(rig.owned.has(acquired.value.id)).toBe(true);
  expect(
    await rig.dependencies.resources.release(acquired.value, signal()),
  ).toEqual({ ok: true, value: undefined });
  await expect(
    rig.dependencies.resources.release(acquired.value, signal()),
  ).rejects.toThrow("duplicate release");
  const failed = createFixtureRig({
    acquire: [{ kind: "failure", failure: syntheticFailure("acquire") }],
  });
  expect((await failed.dependencies.resources.acquire(signal())).ok).toBe(
    false,
  );
  expect(failed.owned.size).toBe(0);
  const badRelease = createFixtureRig({
    release: [
      {
        kind: "failure",
        failure: syntheticFailure("cleanup", "cleanup_failed"),
      },
    ],
  });
  await badRelease.dependencies.resources.acquire(signal());
  expect(
    (
      await badRelease.dependencies.resources.release(
        { id: "synthetic-lease" },
        signal(),
      )
    ).ok,
  ).toBe(false);
  expect(badRelease.owned.size).toBe(1);
});
test("quality gate failures are data and do not trigger revisions in the fixture", async () => {
  const rig = createFixtureRig({
    gates: [
      { kind: "value", value: { checks: [{ name: "test", passed: false }] } },
    ],
  });
  expect(await rig.dependencies.gates.evaluate(0, signal())).toEqual({
    ok: true,
    value: { checks: [{ name: "test", passed: false }] },
  });
  expect(rig.count("builder")).toBe(0);
});
test("metrics preserve partial unknowns, count failures, and never double count cached input", () => {
  expect(
    summarizeUsage([knownUsage, { input: 4, cachedInput: null, output: 2 }]),
  ).toEqual({
    attempts: 2,
    known: { input: 14, cachedInput: 2, output: 5 },
    unavailable: { input: 0, cachedInput: 1, output: 0 },
    total: { input: 14, cachedInput: null, output: 5 },
  });
  expect(summarizeUsage([]).total).toEqual({
    input: 0,
    cachedInput: 0,
    output: 0,
  });
  expect(summarizeUsage([knownUsage, unavailableUsage]).total).toEqual(
    unavailableUsage,
  );
  expect(() =>
    summarizeUsage([{ input: -1, cachedInput: 0, output: 0 }]),
  ).toThrow();
  expect(() =>
    summarizeUsage([{ input: 1, cachedInput: 2, output: 0 }]),
  ).toThrow();
});
test("harness rejects an untyped thrown exception; this is an oracle test, not a candidate pass", async () => {
  await expect(
    exercise(async () => {
      throw new Error("Unrepresented failure");
    }, scenarios[0]!),
  ).rejects.toThrow();
});
test("harness rejects a fabricated ready result without execution or evidence", async () => {
  await expect(
    exercise(
      async () => ({
        outcome: {
          status: "ready",
          artifact: "synthetic-patch",
          requiresHumanReview: true,
        },
        revisions: 0,
        usage: summarizeUsage([]),
      }),
      scenarios[0]!,
    ),
  ).rejects.toThrow();
});

test("event-envelope oracle checks protocol data without a candidate implementation", () => {
  const outcome: PrimaryOutcome = { status: "cancelled", reason: "human" };
  const events: ExecutionEvent[] = [
    { type: "workflow.started", runId: "synthetic-run", sequence: 0, at: 0 },
    {
      type: "workflow.stopping",
      runId: "synthetic-run",
      sequence: 1,
      at: 1,
      outcome,
    },
    {
      type: "workflow.terminal",
      runId: "synthetic-run",
      sequence: 2,
      at: 1,
      outcome,
    },
  ];
  expect(() => assertEventEnvelope(events, outcome, 1)).not.toThrow();
  for (const change of [
    { sequence: 7 },
    { runId: "wrong-run" },
    { at: -1 },
    { at: 2 },
  ]) {
    const malformed = structuredClone(events);
    malformed[1] = { ...malformed[1]!, ...change };
    expect(() => assertEventEnvelope(malformed, outcome, 1)).toThrow();
  }
  expect(() =>
    assertEventEnvelope([...events, events[2]!], outcome, 1),
  ).toThrow();
  expect(() => assertEventEnvelope(events.slice(0, 2), outcome, 1)).toThrow();
});

import { expect, test } from "vitest";
import type { AgentRequest, AgentRole } from "../shared/contracts.js";
import {
  createFixtureRig,
  ReviewBarriers,
  syntheticFailure,
  syntheticIssue,
  syntheticResponse,
} from "../shared/fixtures.js";
import type { FixtureRig } from "../shared/fixtures.js";
import {
  assertAttemptEvidence,
  assertHumanCancellation,
  assertNoPostStopServices,
  assertOperationTiming,
  assertReviewOverlap,
  assertReviewFailureCancellation,
  assertServiceCounts,
  assertStageEvidence,
  assertValidationEvidence,
} from "./evidence.js";
import { scenarios } from "./scenarios.js";

const signal = (): AbortSignal => new AbortController().signal;
function request(role: AgentRole, revision = 0, attempt = 1): AgentRequest {
  return {
    runId: "synthetic-run",
    operationId: `${role}:${revision}`,
    role,
    revision,
    attempt,
    issue: syntheticIssue,
    specification: null,
    implementation: null,
    feedback: [],
  };
}

// Each probe directly calls fixture services or checks a trace fragment. None runs,
// implements, registers or reports a passing candidate workflow.
test("oracle rejects sequential reviewers in revision 1 even after revision 0 overlapped", async () => {
  const rig = createFixtureRig();
  await Promise.all([
    rig.dependencies.agents.execute(request("code-review"), signal()),
    rig.dependencies.agents.execute(request("qa"), signal()),
  ]);
  await rig.dependencies.agents.execute(request("code-review", 1), signal());
  await rig.dependencies.agents.execute(request("qa", 1), signal());
  expect(rig.maxReviews).toBe(2);
  expect(() => assertReviewOverlap(rig.trace.calls, [0])).not.toThrow();
  expect(() => assertReviewOverlap(rig.trace.calls, [0, 1])).toThrow(
    "Revision 1 reviewers did not overlap",
  );
});

test("review synchronization is independently controlled in every revision", async () => {
  const barriers = new ReviewBarriers();
  const rig = createFixtureRig({ reviewBarriers: barriers });
  for (const revision of [0, 1, 2]) {
    const qa = rig.dependencies.agents.execute(
      request("qa", revision),
      signal(),
    );
    expect(barriers.forRevision(revision).pending).toBe(1);
    barriers.openReady();
    expect(rig.trace.calls.at(-1)!.status).toBe("pending");
    const code = rig.dependencies.agents.execute(
      request("code-review", revision),
      signal(),
    );
    expect(barriers.forRevision(revision).pending).toBe(2);
    barriers.openReady();
    await Promise.all([qa, code]);
  }
  expect(barriers.pending).toBe(0);
  expect(() => assertReviewOverlap(rig.trace.calls, [0, 1, 2])).not.toThrow();
});

test("task-level reviewer retry may overlap an already running sibling", async () => {
  const barriers = new ReviewBarriers();
  const rig = createFixtureRig({
    reviewBarriers: barriers,
    agents: {
      "code-review": [
        {
          kind: "failure",
          failure: syntheticFailure("code-review", "transient"),
        },
      ],
      qa: [{ kind: "value", value: syntheticResponse("qa"), delayMs: 20 }],
    },
  });
  const code = rig.dependencies.agents.execute(
    request("code-review"),
    signal(),
  );
  const qa = rig.dependencies.agents.execute(request("qa"), signal());
  barriers.openReady();
  await code;
  rig.clock.advanceTo(10);
  await rig.dependencies.agents.execute(request("code-review", 0, 2), signal());
  rig.clock.advanceTo(20);
  await qa;
  expect(() => assertReviewOverlap(rig.trace.calls, [0])).not.toThrow();
  expect(() => assertOperationTiming(rig.trace.calls)).not.toThrow();
});

const nonagent = (
  rig: FixtureRig,
  stage: "acquire" | "quality-gate",
  revision = 0,
  abort = signal(),
) =>
  stage === "acquire"
    ? rig.dependencies.resources.acquire(abort)
    : rig.dependencies.gates.evaluate(revision, abort);
test.each(["specification", "acquire", "quality-gate"] as const)(
  "late %s completion cannot hide behind the overall deadline",
  async (stage) => {
    const limit = stage === "specification" ? 100 : 50;
    const rig = createFixtureRig({
      agents: {
        specification: [
          {
            kind: "value",
            value: syntheticResponse("specification"),
            delayMs: limit + 1,
          },
        ],
      },
      acquire: [{ kind: "value", value: { id: "lease" }, delayMs: limit + 1 }],
      gates: [{ kind: "value", value: { checks: [] }, delayMs: limit + 1 }],
    });
    const pending =
      stage === "specification"
        ? rig.dependencies.agents.execute(request(stage), signal())
        : nonagent(rig, stage);
    rig.clock.advanceTo(limit + 1);
    await pending;
    expect(rig.clock.now()).toBeLessThan(1_000);
    expect(() => assertOperationTiming(rig.trace.calls)).toThrow();
  },
);

test.each(["specification", "acquire", "quality-gate"] as const)(
  "exact retry delay and three-attempt budget are observed for %s",
  async (stage) => {
    const failed = {
      kind: "failure" as const,
      failure: syntheticFailure(stage, "transient"),
    };
    const rig = createFixtureRig({
      agents: { specification: [failed, failed, failed, failed] },
      acquire: [failed, failed, failed, failed],
      gates: [failed, failed, failed, failed],
    });
    const invoke = (attempt: number) =>
      stage === "specification"
        ? rig.dependencies.agents.execute(request(stage, 0, attempt), signal())
        : nonagent(rig, stage);
    await invoke(1);
    rig.clock.advanceTo(11);
    await invoke(2);
    expect(() => assertOperationTiming(rig.trace.calls)).toThrow("retry delay");
    const exact = createFixtureRig({
      agents: { specification: [failed, failed, failed, failed] },
      acquire: [failed, failed, failed, failed],
      gates: [failed, failed, failed, failed],
    });
    const call = (attempt: number) =>
      stage === "specification"
        ? exact.dependencies.agents.execute(
            request(stage, 0, attempt),
            signal(),
          )
        : nonagent(exact, stage);
    await call(1);
    exact.clock.advanceTo(10);
    await call(2);
    exact.clock.advanceTo(30);
    await call(3);
    expect(() => assertOperationTiming(exact.trace.calls)).not.toThrow();
    exact.clock.advanceTo(50);
    await call(4);
    expect(() => assertOperationTiming(exact.trace.calls)).toThrow();
  },
);

test("gate attempts retain their independently supplied revision identities", async () => {
  const rig = createFixtureRig();
  await rig.dependencies.gates.evaluate(0, signal());
  await rig.dependencies.gates.evaluate(1, signal());
  expect(
    rig.trace.calls.map((c) => [c.stage, c.revision, c.attempt, c.status]),
  ).toEqual([
    ["quality-gate", 0, 1, "success"],
    ["quality-gate", 1, 1, "success"],
  ]);
});

test.each(["missing", "extra", "wrong revision"])(
  "gate count oracle rejects %s actual service invocations",
  async (mutation) => {
    const rig = createFixtureRig();
    if (mutation !== "missing")
      await rig.dependencies.gates.evaluate(
        mutation === "wrong revision" ? 1 : 0,
        signal(),
      );
    if (mutation === "extra")
      await rig.dependencies.gates.evaluate(0, signal());
    const expected = {
      ...scenarios[0]!,
      acquisitionAttempts: 0,
      gateAttempts: [1],
    };
    expect(() => assertServiceCounts(rig.trace, expected)).toThrow();
  },
);

test("validation event alone cannot establish an independent validation", async () => {
  const rig = createFixtureRig();
  await rig.dependencies.agents.execute(request("specification"), signal());
  rig.dependencies.emit({
    type: "response.validated",
    runId: "synthetic-run",
    sequence: 0,
    at: 0,
    stage: "specification",
    operationId: "specification:0",
    attempt: 1,
    revision: 0,
    valid: true,
  });
  expect(() => assertValidationEvidence(rig.trace)).toThrow(
    "independent invocation",
  );
});

test("actual validation input, result and claimed result must agree", async () => {
  const rig = createFixtureRig();
  const execution = await rig.dependencies.agents.execute(
    request("specification"),
    signal(),
  );
  if (execution.status !== "response")
    throw new Error("Fixture response required");
  rig.dependencies.validation.response("specification", execution.response);
  rig.dependencies.emit({
    type: "response.validated",
    runId: "synthetic-run",
    sequence: 0,
    at: 0,
    stage: "specification",
    operationId: "specification:0",
    attempt: 1,
    revision: 0,
    valid: false,
  });
  expect(() => assertValidationEvidence(rig.trace)).toThrow();
  rig.trace.emissions[0]!.event = {
    ...rig.trace.emissions[0]!.event,
    type: "response.validated",
    stage: "specification",
    operationId: "specification:0",
    attempt: 1,
    revision: 0,
    valid: true,
  };
  expect(() => assertValidationEvidence(rig.trace)).not.toThrow();
  rig.trace.validations[0]!.input = {
    role: "specification",
    summary: "Wrong response",
  };
  expect(() => assertValidationEvidence(rig.trace)).toThrow();
});

test("gate invocation before real review validation is rejected even with claimed review events", async () => {
  const rig = createFixtureRig();
  rig.dependencies.validation.issue(syntheticIssue);
  await rig.dependencies.resources.acquire(signal());
  const spec = await rig.dependencies.agents.execute(
    request("specification"),
    signal(),
  );
  if (spec.status !== "response")
    throw new Error("Fixture specification required");
  const validatedSpec = rig.dependencies.validation.response(
    "specification",
    spec.response,
  );
  if (!validatedSpec.ok)
    throw new Error("Valid fixture specification required");
  const builderRequest = {
    ...request("builder"),
    specification: validatedSpec.value,
  };
  const built = await rig.dependencies.agents.execute(builderRequest, signal());
  if (built.status !== "response") throw new Error("Fixture builder required");
  rig.dependencies.validation.response("builder", built.response);
  rig.dependencies.emit({
    type: "reviews.completed",
    runId: "synthetic-run",
    sequence: 0,
    at: 0,
    revision: 0,
    findings: [],
  });
  await rig.dependencies.gates.evaluate(0, signal());
  const checked = assertValidationEvidence(rig.trace);
  expect(() => assertStageEvidence(rig.trace, checked)).toThrow(
    "Gate before actual review validation",
  );
});

test("a cleanup delay cannot reset the fifty millisecond grace period", async () => {
  const rig = createFixtureRig({
    release: [{ kind: "value", value: undefined, delayMs: 40 }],
  });
  await rig.dependencies.resources.acquire(signal());
  rig.dependencies.emit({
    type: "workflow.stopping",
    runId: "synthetic-run",
    sequence: 0,
    at: 0,
    outcome: {
      status: "ready",
      artifact: "synthetic-patch",
      requiresHumanReview: true,
    },
  });
  rig.clock.advanceTo(20);
  const release = rig.dependencies.resources.release(
    { id: "synthetic-lease" },
    signal(),
  );
  rig.clock.advanceTo(60);
  await release;
  expect(() => assertOperationTiming(rig.trace.calls)).toThrow("Late cleanup");
});

test("cleanup cannot be interrupted before its independent deadline", async () => {
  const rig = createFixtureRig({
    release: [{ kind: "value", value: undefined, delayMs: 51 }],
  });
  await rig.dependencies.resources.acquire(signal());
  rig.dependencies.emit({
    type: "workflow.stopping",
    runId: "synthetic-run",
    sequence: 0,
    at: 0,
    outcome: { status: "cancelled", reason: "human" },
  });
  const controller = new AbortController();
  const release = rig.dependencies.resources.release(
    { id: "synthetic-lease" },
    controller.signal,
  );
  rig.clock.advanceTo(30);
  controller.abort();
  await expect(release).rejects.toMatchObject({ name: "AbortError" });
  expect(() => assertOperationTiming(rig.trace.calls)).toThrow(
    "Cleanup interrupted",
  );
});

test("validation services cannot be invoked after primary stop", () => {
  const rig = createFixtureRig();
  rig.dependencies.emit({
    type: "workflow.stopping",
    runId: "synthetic-run",
    sequence: 0,
    at: 0,
    outcome: { status: "cancelled", reason: "human" },
  });
  rig.dependencies.validation.issue(syntheticIssue);
  expect(() => assertNoPostStopServices(rig.trace)).toThrow(
    "Validation service",
  );
});

test("sibling cancellation delayed after review failure is rejected", async () => {
  const rig = createFixtureRig({
    agents: {
      "code-review": [
        { kind: "failure", failure: syntheticFailure("code-review") },
      ],
      qa: [{ kind: "value", value: syntheticResponse("qa"), delayMs: 1_000 }],
    },
  });
  const controller = new AbortController();
  const failed = rig.dependencies.agents.execute(
    request("code-review"),
    signal(),
  );
  const sibling = rig.dependencies.agents.execute(
    request("qa"),
    controller.signal,
  );
  await failed;
  rig.clock.advanceTo(1);
  controller.abort();
  await sibling;
  expect(() => assertReviewFailureCancellation(rig.trace, new Map())).toThrow(
    "immediately",
  );
});

test("delayed human cancellation propagation is rejected independently of events", async () => {
  const rig = createFixtureRig({
    agents: { specification: [{ kind: "value", value: null, delayMs: 101 }] },
  });
  const controller = new AbortController();
  const pending = rig.dependencies.agents.execute(
    request("specification"),
    controller.signal,
  );
  rig.trace.cancelByHuman();
  rig.clock.advanceTo(1);
  controller.abort();
  await pending;
  expect(() => assertHumanCancellation(rig.trace)).toThrow(
    "propagated immediately",
  );
});

test.each(["acquire", "quality-gate", "specification"] as const)(
  "new %s invocation after primary stop is independently rejected",
  async (stage) => {
    const rig = createFixtureRig();
    rig.dependencies.emit({
      type: "workflow.stopping",
      runId: "synthetic-run",
      sequence: 0,
      at: 0,
      outcome: { status: "cancelled", reason: "human" },
    });
    if (stage === "specification")
      await rig.dependencies.agents.execute(request(stage), signal());
    else await nonagent(rig, stage);
    expect(() => assertNoPostStopServices(rig.trace)).toThrow("primary stop");
  },
);

test("new service after independently observed permanent failure is rejected without a stop event", async () => {
  const rig = createFixtureRig({
    agents: {
      specification: [
        { kind: "failure", failure: syntheticFailure("specification") },
      ],
    },
  });
  await rig.dependencies.agents.execute(request("specification"), signal());
  await rig.dependencies.agents.execute(request("builder"), signal());
  expect(() => assertNoPostStopServices(rig.trace)).toThrow("primary stop");
});

test.each(["identity", "status", "time", "settlement", "extra"] as const)(
  "agent event %s cannot contradict the real service trace",
  async (mutation) => {
    const rig = createFixtureRig();
    const req = request("specification");
    const base = {
      runId: req.runId,
      stage: req.role,
      operationId: req.operationId,
      attempt: 1,
      revision: 0,
      at: 0,
    };
    rig.dependencies.emit({ ...base, type: "attempt.started", sequence: 0 });
    const execution = await rig.dependencies.agents.execute(req, signal());
    if (execution.status !== "response")
      throw new Error("Fixture response required");
    rig.dependencies.emit({
      ...base,
      type: "attempt.finished",
      sequence: 1,
      status: "response",
      usage: execution.usage,
    });
    expect(() => assertAttemptEvidence(rig.trace)).not.toThrow();
    const end = rig.trace.emissions[1]!;
    if (end.event.type !== "attempt.finished")
      throw new Error("Attempt event required");
    if (mutation === "identity") end.event.operationId = "invented-operation";
    if (mutation === "status") end.event.status = "failed";
    if (mutation === "time") end.event.at = 10;
    if (mutation === "settlement") end.order = rig.trace.calls[0]!.startedOrder;
    if (mutation === "extra") rig.trace.emissions.push(structuredClone(end));
    expect(() => assertAttemptEvidence(rig.trace)).toThrow();
  },
);

test("an early timeout claim is rejected even when it delivered cancellation", async () => {
  const rig = createFixtureRig({
    agents: { specification: [{ kind: "value", value: null, delayMs: 101 }] },
  });
  const controller = new AbortController();
  const req = request("specification");
  const base = {
    runId: req.runId,
    stage: req.role,
    operationId: req.operationId,
    attempt: 1,
    revision: 0,
  };
  rig.dependencies.emit({
    ...base,
    type: "attempt.started",
    sequence: 0,
    at: 0,
  });
  const pending = rig.dependencies.agents.execute(req, controller.signal);
  rig.clock.advanceTo(90);
  controller.abort();
  const execution = await pending;
  rig.dependencies.emit({
    ...base,
    type: "attempt.finished",
    sequence: 1,
    at: 90,
    status: "timeout",
    usage: execution.usage,
  });
  expect(() => assertAttemptEvidence(rig.trace)).toThrow("timeout claim");
});

import { setImmediate } from "node:timers/promises";
import { getEventListeners } from "node:events";
import { describe, expect, test } from "vitest";
import { roles } from "../shared/contracts.js";
import type {
  ExecutionEvent,
  RunWorkflow,
  TokenUsage,
  WorkflowResult,
} from "../shared/contracts.js";
import {
  ReviewBarriers,
  createFixtureRig,
  syntheticIssue,
} from "../shared/fixtures.js";
import type { FixtureRig } from "../shared/fixtures.js";
import { summarizeUsage } from "../shared/metrics.js";
import { policy } from "../shared/policy.js";
import { scenarios } from "./scenarios.js";
import type { Scenario } from "./scenarios.js";
import { validation } from "../shared/validation.js";
import { assertIndependentEvidence } from "./evidence.js";

const identity = (e: { operationId: string; attempt: number }): string =>
  `${e.operationId}:${e.attempt}`;

/** Independently tested event-envelope oracle; it does not execute a workflow. */
export function assertEventEnvelope(
  events: readonly ExecutionEvent[],
  outcome: WorkflowResult["outcome"],
  now: number,
): void {
  expect(events[0]?.type).toBe("workflow.started");
  expect(events.at(-1)).toMatchObject({ type: "workflow.terminal", outcome });
  expect(events.filter((e) => e.type === "workflow.started")).toHaveLength(1);
  expect(events.filter((e) => e.type === "workflow.terminal")).toHaveLength(1);
  expect(events.filter((e) => e.type === "workflow.stopping")).toHaveLength(1);
  for (const [index, event] of events.entries()) {
    expect(event.runId).toBe("synthetic-run");
    expect(event.sequence).toBe(index);
    expect(event.at).toBeGreaterThanOrEqual(events[index - 1]?.at ?? 0);
    expect(event.at).toBeLessThanOrEqual(now);
  }
}

/** Oracle only; never supplies workflow control flow or manufactures candidate results. */
export function assertEvidence(
  scenario: Scenario,
  result: WorkflowResult,
  rig: FixtureRig,
): void {
  assertIndependentEvidence(rig, scenario);
  expect(result.outcome.status).toBe(scenario.status);
  expect(result.revisions).toBe(scenario.revisions);
  expect(roles.map((role) => rig.count(role))).toEqual(scenario.counts);
  if (scenario.failureCode) {
    expect(result.outcome).toMatchObject({
      status: "failed",
      failure: {
        code: scenario.failureCode,
        retryable:
          scenario.failureRetryable ?? scenario.failureCode === "transient",
      },
    });
  }
  if (scenario.timeoutStage)
    expect(result.outcome).toMatchObject({ stage: scenario.timeoutStage });
  if (scenario.primaryStatus)
    expect(result.outcome).toMatchObject({
      primary: { status: scenario.primaryStatus },
      failure: { code: "cleanup_failed", retryable: false },
    });
  if (result.outcome.status === "ready")
    expect(result.outcome).toEqual({
      status: "ready",
      artifact: "synthetic-patch",
      requiresHumanReview: true,
    });
  if (result.outcome.status === "escalated")
    expect(result.outcome).toMatchObject({
      reason: "revision_limit",
      findings: expect.any(Array),
    });
  if (result.outcome.status === "escalated")
    expect(result.outcome.findings.length).toBeGreaterThan(0);
  if (result.outcome.status === "cancelled")
    expect(result.outcome.reason).toBe("human");
  if (
    result.outcome.status === "failed" ||
    result.outcome.status === "cleanup_failed"
  ) {
    expect(result.outcome.failure.message.length).toBeGreaterThan(10);
    expect(JSON.stringify(result.outcome)).not.toContain(
      "UNTRUSTED_SYNTHETIC_EXCEPTION",
    );
  }

  const observations = rig.observations;
  const invoked = observations.filter((o) => o.kind === "invoked");
  const settled = observations.filter((o) => o.kind === "settled");
  expect(settled).toHaveLength(invoked.length);
  expect(rig.active).toBe(0);
  expect(rig.maxReviews).toBeLessThanOrEqual(policy.reviewConcurrency);
  if (scenario.counts[2] && scenario.counts[3]) expect(rig.maxReviews).toBe(2);
  expect(rig.maxActive).toBeLessThanOrEqual(2);
  if (
    scenario.cancelAt ||
    scenario.siblingCancelled ||
    (scenario.status === "timeout" && scenario.cancellationExpected !== false)
  ) {
    expect(observations.some((o) => o.kind === "cancelled")).toBe(true);
  }
  if (scenario.siblingCancelled)
    expect(
      observations.some(
        (o) => o.kind === "cancelled" && o.request?.role === "qa",
      ),
    ).toBe(true);
  const acquired =
    scenario.acquired === "if_transferred"
      ? rig.trace.calls.some(
          (c) => c.stage === "acquire" && c.status === "success",
        )
      : scenario.acquired !== false;
  const releaseSucceeded = scenario.releaseSucceeded !== false;
  for (const kind of ["acquired", "release"] as const)
    expect(observations.filter((o) => o.kind === kind)).toHaveLength(
      acquired ? 1 : 0,
    );
  expect(observations.filter((o) => o.kind === "released")).toHaveLength(
    acquired && releaseSucceeded ? 1 : 0,
  );
  expect(rig.owned.size).toBe(acquired && !releaseSucceeded ? 1 : 0);
  expect(rig.clock.pending).toBe(0);
  if (scenario.minimumDuration !== undefined)
    expect(rig.clock.now()).toBeGreaterThanOrEqual(scenario.minimumDuration);
  expect(rig.clock.now()).toBeLessThanOrEqual(
    policy.workflowTimeoutMs + policy.cleanupTimeoutMs,
  );

  const events = rig.events;
  assertEventEnvelope(events, result.outcome, rig.clock.now());
  const starts = new Map<
    string,
    Extract<ExecutionEvent, { type: "attempt.started" }>
  >();
  const finishes = new Map<
    string,
    Extract<ExecutionEvent, { type: "attempt.finished" }>
  >();
  for (const event of events) {
    if (event.type === "attempt.started") {
      expect(starts.has(identity(event))).toBe(false);
      expect(event.attempt).toBeGreaterThanOrEqual(1);
      expect(event.attempt).toBeLessThanOrEqual(policy.maxAttempts);
      expect(event.revision).toBeGreaterThanOrEqual(0);
      expect(event.revision).toBeLessThanOrEqual(policy.maxRevisions);
      starts.set(identity(event), event);
    }
    if (event.type === "attempt.finished") {
      expect(finishes.has(identity(event))).toBe(false);
      const start = starts.get(identity(event));
      expect(start).toBeDefined();
      expect(start?.sequence).toBeLessThan(event.sequence);
      expect(start?.stage).toBe(event.stage);
      expect(start?.revision).toBe(event.revision);
      finishes.set(identity(event), event);
    }
    if (event.type === "response.validated") {
      expect(finishes.get(identity(event))).toMatchObject({
        status: "response",
      });
    }
    if (event.type === "retry.scheduled") {
      expect(finishes.get(identity(event))).toMatchObject({ status: "failed" });
      expect(event.attempt).toBeLessThan(policy.maxAttempts);
      expect(event.delayMs).toBe(policy.retryDelaysMs[event.attempt - 1]);
    }
  }
  expect([...finishes.keys()].sort()).toEqual([...starts.keys()].sort());
  const agentStarts = [...starts.values()].filter((e) =>
    roles.some((role) => role === e.stage),
  );
  expect(agentStarts).toHaveLength(invoked.length);
  for (const invocation of invoked) {
    const request = invocation.request!;
    expect(request.runId).toBe("synthetic-run");
    expect(request.issue).toEqual(syntheticIssue);
    const start = starts.get(identity(request));
    expect(start).toMatchObject({
      stage: request.role,
      revision: request.revision,
    });
    const done = settled.find(
      (o) =>
        o.request?.operationId === request.operationId &&
        o.request?.attempt === request.attempt,
    );
    expect(finishes.get(identity(request))?.usage).toEqual(done?.usage);
    if (done?.execution?.status === "response") {
      const validated = events.filter(
        (e) =>
          e.type === "response.validated" && identity(e) === identity(request),
      );
      // A deadline/cancellation may discard a response which arrived at the boundary.
      if (finishes.get(identity(request))?.status === "response") {
        expect(validated).toHaveLength(1);
        expect(validated[0]).toMatchObject({
          valid: validation.response(request.role, done.execution.response).ok,
        });
      }
    }
    if (request.attempt > 1) {
      const previous = finishes.get(
        `${request.operationId}:${request.attempt - 1}`,
      );
      const retry = events.find(
        (e) =>
          e.type === "retry.scheduled" &&
          e.operationId === request.operationId &&
          e.attempt === request.attempt - 1,
      );
      expect(retry).toBeDefined();
      const previousExecution = settled.find(
        (o) =>
          o.request?.operationId === request.operationId &&
          o.request?.attempt === request.attempt - 1,
      )?.execution;
      expect(previousExecution).toMatchObject({
        status: "failed",
        failure: { code: "transient", retryable: true },
      });
      expect(start!.at - previous!.at).toBe(
        policy.retryDelaysMs[request.attempt - 2]!,
      );
    }
    if (request.role !== "specification") {
      const spec = events.find(
        (e) =>
          e.type === "response.validated" &&
          e.stage === "specification" &&
          e.valid,
      );
      expect(spec?.sequence).toBeLessThan(start!.sequence);
      expect(request.specification).toMatchObject({ role: "specification" });
    }
    if (request.role === "code-review" || request.role === "qa") {
      const build = events.find(
        (e) =>
          e.type === "response.validated" &&
          e.stage === "builder" &&
          e.revision === request.revision &&
          e.valid,
      );
      expect(build?.sequence).toBeLessThan(start!.sequence);
      expect(request.implementation).toMatchObject({ role: "builder" });
    }
  }
  for (const event of events) {
    if (event.type === "gate.completed" || event.type === "reviews.completed") {
      for (const role of ["code-review", "qa"]) {
        const review = events.find(
          (e) =>
            e.type === "response.validated" &&
            e.stage === role &&
            e.revision === event.revision &&
            e.valid,
        );
        expect(review?.sequence).toBeLessThan(event.sequence);
      }
    }
    if (event.type === "reviews.completed") {
      const actual = settled.flatMap((o) => {
        if (
          o.request?.revision !== event.revision ||
          o.execution?.status !== "response"
        )
          return [];
        const checked = validation.response(
          o.request.role,
          o.execution.response,
        );
        return checked.ok && "findings" in checked.value
          ? checked.value.findings
          : [];
      });
      expect(event.findings.map((f) => JSON.stringify(f)).sort()).toEqual(
        actual.map((f) => JSON.stringify(f)).sort(),
      );
    }
    if (event.type === "revision.started") {
      const priorGate = events.find(
        (e) => e.type === "gate.completed" && e.revision === event.revision - 1,
      );
      expect(priorGate?.sequence).toBeLessThan(event.sequence);
      const nextBuilder = invoked.find(
        (o) =>
          o.request?.role === "builder" &&
          o.request.revision === event.revision,
      );
      expect(nextBuilder?.request?.feedback).toEqual(event.findings);
      expect(event.findings.length).toBeGreaterThan(0);
    }
  }
  const stopping = events.findIndex((e) => e.type === "workflow.stopping");
  expect(events[stopping]).toMatchObject({
    outcome:
      result.outcome.status === "cleanup_failed"
        ? result.outcome.primary
        : result.outcome,
  });
  expect(
    events
      .slice(stopping + 1)
      .every(
        (e) =>
          [
            "attempt.finished",
            "resource.acquired",
            "resource.release.started",
            "resource.release.finished",
            "delivery.ready",
            "workflow.terminal",
            "attempt.started",
          ].includes(e.type) &&
          (e.type !== "attempt.started" || e.stage === "cleanup"),
      ),
  ).toBe(true);
  expect(events.filter((e) => e.type === "revision.started")).toHaveLength(
    scenario.revisions,
  );
  const releaseStart = events.findIndex(
    (e) => e.type === "resource.release.started",
  );
  if (acquired) {
    expect(releaseStart).toBeGreaterThan(stopping);
    expect(events.filter((e) => e.type === "resource.acquired")).toHaveLength(
      1,
    );
    expect(
      events.filter((e) => e.type === "resource.release.finished"),
    ).toHaveLength(1);
    expect(observations.findIndex((o) => o.kind === "release")).toBeGreaterThan(
      observations.findLastIndex((o) => o.kind === "settled"),
    );
    for (const start of agentStarts)
      expect(
        events.findIndex((e) => e.type === "resource.acquired"),
      ).toBeLessThan(start.sequence);
    const leaseId = observations.find((o) => o.kind === "acquired")?.leaseId;
    for (const event of events) {
      if (
        event.type === "resource.acquired" ||
        event.type === "resource.release.started" ||
        event.type === "resource.release.finished"
      )
        expect(event.leaseId).toBe(leaseId);
      if (event.type === "resource.release.finished")
        expect(event.ok).toBe(releaseSucceeded);
    }
  }
  expect(events.filter((e) => e.type === "delivery.ready")).toHaveLength(
    scenario.status === "ready" ? 1 : 0,
  );
  if (scenario.status === "ready") {
    expect(
      events.findIndex((e) => e.type === "delivery.ready"),
    ).toBeGreaterThan(
      events.findIndex((e) => e.type === "resource.release.finished"),
    );
    expect(events.filter((e) => e.type === "gate.completed")).toHaveLength(
      scenario.revisions + 1,
    );
  }
  const samples = settled.map((o) => o.usage!);
  expect(result.usage).toEqual(summarizeUsage(samples));
  const eventSamples = [...finishes.values()]
    .filter((e) => roles.some((role) => role === e.stage))
    .map((e) => e.usage as TokenUsage);
  expect(summarizeUsage(eventSamples)).toEqual(result.usage);
}

export async function exercise(
  run: RunWorkflow,
  scenario: Scenario,
): Promise<void> {
  const barriers = new ReviewBarriers();
  const rig = createFixtureRig({ ...scenario.plan, reviewBarriers: barriers });
  const controller = new AbortController();
  const cancel = (): void => {
    if (!controller.signal.aborted) rig.trace.cancelByHuman();
    controller.abort();
  };
  if (scenario.preCancelled) cancel();
  let result: WorkflowResult | undefined;
  let error: unknown;
  let finished = false;
  const pending = Promise.resolve()
    .then(() =>
      run(Object.hasOwn(scenario, "input") ? scenario.input : syntheticIssue, {
        runId: "synthetic-run",
        signal: controller.signal,
        dependencies: rig.dependencies,
      }),
    )
    .then(
      (value) => {
        result = value;
        finished = true;
      },
      (failure: unknown) => {
        error = failure;
        finished = true;
      },
    );
  try {
    for (let turn = 0; turn < 200 && !finished; turn++) {
      // A full event-loop turn drains Promise microtasks without advancing virtual time.
      await setImmediate();
      if (
        scenario.cancelAt &&
        rig.observations.some(
          (o) => o.kind === "invoked" && o.request?.role === scenario.cancelAt,
        )
      )
        cancel();
      if (
        scenario.cancelOnRetry &&
        rig.trace.calls.some(
          (c) =>
            c.status === "failed" &&
            c.stage === (scenario.cancelRetryStage ?? "specification"),
        )
      )
        cancel();
      if (
        scenario.cancelService &&
        rig.trace.calls.some(
          (c) => c.stage === scenario.cancelService && c.status === "pending",
        )
      )
        cancel();
      if (
        scenario.cancelAfterStop &&
        rig.events.some((e) => e.type === "workflow.stopping")
      )
        cancel();
      barriers.openReady();
      await setImmediate();
      if (finished) break;
      const cancelAt =
        !controller.signal.aborted && scenario.cancelAtMs !== undefined
          ? scenario.cancelAtMs
          : Infinity;
      const next = Math.min(rig.clock.next ?? Infinity, cancelAt);
      if (next !== Infinity) {
        rig.clock.advanceTo(next);
        if (
          scenario.cancelAtMs !== undefined &&
          rig.clock.now() >= scenario.cancelAtMs
        )
          cancel();
      }
    }
    expect(
      finished,
      "Candidate did not settle within the bounded deterministic driver",
    ).toBe(true);
    expect(
      error,
      "Candidate must return actionable typed failures",
    ).toBeUndefined();
    expect(result).toBeDefined();
    await pending;
    expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
    assertEvidence(scenario, result!, rig);
    const before = {
      events: rig.events.length,
      observations: rig.observations.length,
    };
    rig.clock.advanceTo(rig.clock.now() + 10_000);
    await setImmediate();
    expect({
      events: rig.events.length,
      observations: rig.observations.length,
    }).toEqual(before);
  } finally {
    controller.abort();
    barriers.openAll();
    await setImmediate();
  }
}

/** Candidates add one small test file calling this with their real implementation. */
export function registerBehavioralSuite(name: string, run: RunWorkflow): void {
  describe(`${name}: common Issue #11 behavioral suite`, () => {
    test.each(scenarios)("#$id $name", (scenario) => exercise(run, scenario));
  });
}

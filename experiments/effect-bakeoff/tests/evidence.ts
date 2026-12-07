import { expect } from "vitest";
import type {
  ExecutionEvent,
  Finding,
  QualityGateResult,
  Stage,
} from "../shared/contracts.js";
import type { FixtureRig } from "../shared/fixtures.js";
import { policy } from "../shared/policy.js";
import type {
  FixtureTrace,
  ServiceCall,
  ValidationCall,
} from "../shared/trace.js";
import { validation } from "../shared/validation.js";
import type { Scenario } from "./scenarios.js";

const reviewer = (call: ServiceCall): boolean =>
  call.stage === "code-review" || call.stage === "qa";
const scope = (call: ServiceCall): string =>
  `${call.stage}:${call.stage === "cleanup" ? 0 : call.revision}`;
const failure = (call: ServiceCall) => {
  const result = call.result;
  return result &&
    ("status" in result ? result.status === "failed" : !result.ok) &&
    "failure" in result
    ? result.failure
    : null;
};
const retryable = (call: ServiceCall): boolean =>
  failure(call)?.code === "transient" && failure(call)?.retryable === true;
export function operationDeadline(call: ServiceCall): number {
  const limit =
    call.stage === "acquire"
      ? policy.acquisitionTimeoutMs
      : call.stage === "quality-gate"
        ? policy.gateTimeoutMs
        : call.stage === "cleanup"
          ? policy.cleanupTimeoutMs
          : policy.agentTimeoutMs;
  return call.stage === "cleanup"
    ? (call.primaryStopAt ?? call.startedAt) + limit
    : Math.min(call.startedAt + limit, policy.workflowTimeoutMs);
}

/** Interval ordering distinguishes true overlap even when all timestamps are equal. */
export function assertReviewOverlap(
  calls: readonly ServiceCall[],
  revisions: readonly number[],
): void {
  for (const revision of revisions) {
    const reviews = calls.filter(
      (call) => reviewer(call) && call.revision === revision,
    );
    const code = reviews.filter((call) => call.stage === "code-review");
    const qa = reviews.filter((call) => call.stage === "qa");
    expect(
      code.length,
      `Revision ${revision} code review missing`,
    ).toBeGreaterThan(0);
    expect(qa.length, `Revision ${revision} QA missing`).toBeGreaterThan(0);
    expect(
      code.some((a) =>
        qa.some(
          (b) =>
            a.startedOrder < b.settledOrder! &&
            b.startedOrder < a.settledOrder!,
        ),
      ),
      `Revision ${revision} reviewers did not overlap`,
    ).toBe(true);
    for (const call of reviews) {
      const active = reviews.filter(
        (other) =>
          other.startedOrder <= call.startedOrder &&
          other.settledOrder! > call.startedOrder,
      );
      expect(active.length).toBeLessThanOrEqual(policy.reviewConcurrency);
      expect(new Set(active.map((other) => other.stage)).size).toBe(
        active.length,
      );
    }
  }
}

/** Independent call times, signal delivery and retry budgets; no event claims used. */
export function assertOperationTiming(calls: readonly ServiceCall[]): void {
  const groups = new Map<string, ServiceCall[]>();
  for (const call of calls) {
    expect(
      call.initiallyAborted,
      "Service invoked with an already cancelled signal",
    ).toBe(false);
    if (call.stage !== "cleanup")
      expect(call.startedAt).toBeLessThan(policy.workflowTimeoutMs);
    expect(call.status, `Service ${call.id} still pending`).not.toBe("pending");
    expect(call.settledOrder).not.toBeNull();
    expect(call.settledAt).not.toBeNull();
    expect(call.settledAt!).toBeGreaterThanOrEqual(call.startedAt);
    expect(
      call.settledAt!,
      `Late ${scope(call)} settlement`,
    ).toBeLessThanOrEqual(operationDeadline(call));
    if (call.abortedAt !== null) {
      expect(call.abortedAt).toBeGreaterThanOrEqual(call.startedAt);
      expect(call.abortedAt).toBeLessThanOrEqual(operationDeadline(call));
      expect(call.abortedOrder!).toBeLessThan(call.settledOrder!);
      if (call.stage === "cleanup")
        expect(
          call.abortedAt,
          "Cleanup interrupted before its independent deadline",
        ).toBe(operationDeadline(call));
    }
    const group = groups.get(scope(call)) ?? [];
    group.push(call);
    groups.set(scope(call), group);
    expect(call.attempt).toBe(group.length);
    expect(group.length).toBeLessThanOrEqual(
      call.stage === "cleanup" ? 1 : policy.maxAttempts,
    );
    const previous = group.at(-2);
    if (previous) {
      expect(retryable(previous), `Nontransient ${scope(call)} retry`).toBe(
        true,
      );
      expect(previous.abortedAt).toBeNull();
      expect(previous.settledOrder!).toBeLessThan(call.startedOrder);
      expect(
        call.startedAt - previous.settledAt!,
        `Incorrect ${scope(call)} retry delay`,
      ).toBe(policy.retryDelaysMs[group.length - 2]);
      if (call.request && previous.request)
        expect(call.request.operationId).toBe(previous.request.operationId);
    }
  }
}

/** Correlate real validation calls with real responses and their event claims. */
export function assertValidationEvidence(
  trace: FixtureTrace,
): Map<number, ValidationCall> {
  const matches = new Map<number, ValidationCall>();
  for (const checked of trace.validations.filter(
    (call) => call.kind === "response",
  )) {
    const call = trace.calls.findLast(
      (candidate) =>
        candidate.stage === checked.role &&
        candidate.status === "response" &&
        candidate.settledOrder! < checked.order,
    );
    expect(call, "Validation without a settled service response").toBeDefined();
    expect(matches.has(call!.id), "Duplicate response validation").toBe(false);
    expect(call!.result).toHaveProperty("response");
    if (
      !call!.result ||
      !("status" in call!.result) ||
      call!.result.status !== "response"
    )
      throw new Error("Response evidence missing");
    expect(checked.input).toEqual(call!.result.response);
    expect(checked.result).toEqual(
      validation.response(checked.role!, checked.input),
    );
    matches.set(call!.id, checked);
  }
  for (const emission of trace.emissions) {
    const event = emission.event;
    if (event.type !== "response.validated") continue;
    const call = trace.calls.find(
      (candidate) =>
        candidate.request?.operationId === event.operationId &&
        candidate.attempt === event.attempt,
    );
    const checked = call ? matches.get(call.id) : undefined;
    expect(
      checked,
      "Validation event has no independent invocation",
    ).toBeDefined();
    expect(checked!.order).toBeLessThan(emission.order);
    expect(checked!.at).toBe(event.at);
    expect(event.stage).toBe(call!.stage);
    expect(event.revision).toBe(call!.revision);
    expect(event.valid).toBe(checked!.result.ok);
  }
  return matches;
}

export function assertNoPostStopServices(trace: FixtureTrace): void {
  const stop = trace.emissions.find(
    (e) => e.event.type === "workflow.stopping",
  );
  const terminal = trace.emissions.find(
    (e) => e.event.type === "workflow.terminal",
  );
  const witnesses = [
    ...trace.validations.filter((v) => !v.result.ok).map((v) => v.order),
    ...trace.calls
      .filter(
        (call) =>
          call.stage !== "cleanup" &&
          (call.status === "threw" ||
            call.status === "cancelled" ||
            (failure(call) &&
              (!retryable(call) || call.attempt === policy.maxAttempts)) ||
            call.settledAt! >= operationDeadline(call)),
      )
      .map((call) => call.settledOrder!),
    ...(stop ? [stop.order] : []),
  ];
  const firstStop = witnesses.length ? Math.min(...witnesses) : Infinity;
  for (const validation of trace.validations) {
    expect(
      validation.order,
      "Validation service invoked after primary stop",
    ).toBeLessThanOrEqual(firstStop);
    if (validation.order === firstStop)
      expect(validation.result.ok).toBe(false);
  }
  for (const call of trace.calls) {
    if (call.stage !== "cleanup" && trace.humanCancellation)
      expect(
        call.startedOrder,
        "New service after human cancellation",
      ).toBeLessThan(trace.humanCancellation.order);
    expect(
      call.startedOrder,
      "Service invoked after terminal publication",
    ).toBeLessThan(terminal?.order ?? Infinity);
    if (call.stage !== "cleanup")
      expect(call.startedOrder, "New service after primary stop").toBeLessThan(
        firstStop,
      );
    else {
      expect(stop, "Cleanup without primary stop").toBeDefined();
      expect(call.startedOrder).toBeGreaterThan(stop!.order);
      const acquired = trace.calls.find(
        (c) => c.stage === "acquire" && c.status === "success",
      );
      expect(acquired, "Cleanup without ownership").toBeDefined();
      for (const prior of trace.calls.filter((c) => c.stage !== "cleanup"))
        expect(prior.settledOrder!).toBeLessThan(call.startedOrder);
    }
  }
}

export function assertHumanCancellation(trace: FixtureTrace): void {
  const human = trace.humanCancellation;
  if (!human) return;
  for (const call of trace.calls.filter(
    (c) =>
      c.stage !== "cleanup" &&
      c.startedOrder < human.order &&
      c.settledOrder! > human.order,
  )) {
    expect(
      call.abortedAt,
      "Human cancellation was not propagated immediately",
    ).toBe(human.at);
    expect(call.settledAt).toBe(human.at);
  }
}

/** Pair every service invocation/settlement with exactly one claimed attempt. */
export function assertAttemptEvidence(trace: FixtureTrace): void {
  const starts = trace.emissions.filter(
    (e) => e.event.type === "attempt.started",
  );
  const finishes = trace.emissions.filter(
    (e) => e.event.type === "attempt.finished",
  );
  expect(starts).toHaveLength(trace.calls.length);
  expect(finishes).toHaveLength(trace.calls.length);
  const used = new Set<number>();
  const ids = new Map<string, string>();
  for (const call of trace.calls) {
    const start = starts.find((e) => {
      const event = e.event;
      return (
        event.type === "attempt.started" &&
        event.stage === call.stage &&
        event.attempt === call.attempt &&
        (call.stage === "cleanup" || event.revision === call.revision)
      );
    });
    expect(start, `Unreported ${scope(call)} invocation`).toBeDefined();
    const event = start!.event as Extract<
      ExecutionEvent,
      { type: "attempt.started" }
    >;
    expect(used.has(start!.order)).toBe(false);
    used.add(start!.order);
    expect(start!.order).toBeLessThan(call.startedOrder);
    expect(event.at).toBe(call.startedAt);
    if (call.request) expect(event.operationId).toBe(call.request.operationId);
    const previousId = ids.get(scope(call));
    if (previousId) expect(event.operationId).toBe(previousId);
    else {
      expect([...ids.values()]).not.toContain(event.operationId);
      ids.set(scope(call), event.operationId);
    }
    const finished = finishes.filter(
      (e) =>
        e.event.type === "attempt.finished" &&
        e.event.operationId === event.operationId &&
        e.event.attempt === event.attempt,
    );
    expect(finished).toHaveLength(1);
    const end = finished[0]!;
    const endEvent = end.event as Extract<
      ExecutionEvent,
      { type: "attempt.finished" }
    >;
    expect(end.order).toBeGreaterThan(call.settledOrder!);
    expect(endEvent).toMatchObject({
      stage: event.stage,
      revision: event.revision,
      at: call.settledAt,
    });
    if (endEvent.status === "timeout") {
      expect(call.settledAt, "Early or late timeout claim").toBe(
        operationDeadline(call),
      );
      // A response may settle exactly at the deadline before cancellation can reach it.
      if (call.status !== "response" && call.status !== "success")
        expect(call.abortedAt).toBe(operationDeadline(call));
    } else {
      expect(endEvent.status).toBe(
        call.status === "threw" ? "failed" : call.status,
      );
      if (call.stage !== "cleanup" && call.status !== "cancelled")
        expect(call.settledAt!).toBeLessThan(operationDeadline(call));
    }
    const usage =
      call.result && "status" in call.result
        ? call.result.usage
        : call.request
          ? { input: null, cachedInput: null, output: null }
          : null;
    expect(endEvent.usage).toEqual(usage);
  }
  for (const emission of trace.emissions)
    expect(emission.event.at).toBe(emission.at);
  const retries = trace.emissions.filter(
    (e) => e.event.type === "retry.scheduled",
  );
  for (const retry of retries) {
    const e = retry.event as Extract<
      ExecutionEvent,
      { type: "retry.scheduled" }
    >;
    expect(
      retries.filter(
        (r) =>
          r.event.type === "retry.scheduled" &&
          r.event.operationId === e.operationId &&
          r.event.attempt === e.attempt,
      ),
    ).toHaveLength(1);
    const start = starts.find(
      (s) =>
        s.event.type === "attempt.started" &&
        s.event.operationId === e.operationId &&
        s.event.attempt === e.attempt,
    );
    const call = start
      ? trace.calls.find(
          (c) =>
            c.startedOrder > start.order &&
            c.stage === e.stage &&
            c.attempt === e.attempt &&
            c.revision === e.revision,
        )
      : undefined;
    expect(
      call && retryable(call),
      "Retry event without a transient failed operation",
    ).toBe(true);
    expect(e.attempt).toBeLessThan(policy.maxAttempts);
    expect(e.delayMs).toBe(policy.retryDelaysMs[e.attempt - 1]);
    expect(retry.at).toBe(call!.settledAt);
    expect(retry.order).toBeGreaterThan(call!.settledOrder!);
  }
  for (const call of trace.calls.filter((c) => c.attempt > 1)) {
    const start = starts.find(
      (s) =>
        s.event.type === "attempt.started" &&
        s.event.stage === call.stage &&
        s.event.attempt === call.attempt &&
        s.event.revision === call.revision,
    )!;
    const id = (
      start.event as Extract<ExecutionEvent, { type: "attempt.started" }>
    ).operationId;
    const priorRetry = retries.filter(
      (r) =>
        r.event.type === "retry.scheduled" &&
        r.event.operationId === id &&
        r.event.attempt === call.attempt - 1,
    );
    expect(priorRetry).toHaveLength(1);
    expect(priorRetry[0]!.order).toBeLessThan(call.startedOrder);
  }
}

/** Stage order uses actual validation, invocation and settlement, not event-only prerequisites. */
export function assertStageEvidence(
  trace: FixtureTrace,
  checked: Map<number, ValidationCall>,
): void {
  const validBefore = (
    stage: Stage,
    revision: number,
    order: number,
  ): boolean =>
    trace.calls.some(
      (c) =>
        c.stage === stage &&
        c.revision === revision &&
        checked.get(c.id)?.result.ok &&
        checked.get(c.id)!.order < order,
    );
  const issue = trace.validations.filter((v) => v.kind === "issue");
  expect(issue.length).toBeLessThanOrEqual(1);
  for (const v of issue) expect(v.result).toEqual(validation.issue(v.input));
  const valueBefore = (
    stage: Stage,
    revision: number,
    order: number,
  ): unknown => {
    const call = trace.calls.findLast(
      (c) =>
        c.stage === stage &&
        c.revision === revision &&
        checked.get(c.id)?.result.ok &&
        checked.get(c.id)!.order < order,
    );
    const result = call ? checked.get(call.id)?.result : undefined;
    return result?.ok ? result.value : null;
  };
  for (const call of trace.calls) {
    if (call.stage === "cleanup") continue;
    expect(
      issue.some((v) => v.result.ok && v.order < call.startedOrder),
      "Service before approved input validation",
    ).toBe(true);
    if (call.stage === "acquire") continue;
    if (call.request) {
      const approved = issue[0]?.result;
      expect(call.request.issue).toEqual(approved?.ok ? approved.value : null);
      expect(call.request.specification).toEqual(
        call.stage === "specification"
          ? null
          : valueBefore("specification", 0, call.startedOrder),
      );
      if (reviewer(call))
        expect(call.request.implementation).toEqual(
          valueBefore("builder", call.revision, call.startedOrder),
        );
    }
    expect(
      trace.calls.some(
        (c) =>
          c.stage === "acquire" &&
          c.status === "success" &&
          c.settledOrder! < call.startedOrder,
      ),
      "Service before resource acquisition",
    ).toBe(true);
    if (call.stage === "specification") expect(call.revision).toBe(0);
    else
      expect(
        validBefore("specification", 0, call.startedOrder),
        "Service before actual specification validation",
      ).toBe(true);
    if (call.stage === "code-review" || call.stage === "qa")
      expect(
        validBefore("builder", call.revision, call.startedOrder),
        "Review before actual builder validation",
      ).toBe(true);
    if (call.stage === "quality-gate") {
      expect(
        validBefore("code-review", call.revision, call.startedOrder) &&
          validBefore("qa", call.revision, call.startedOrder),
        "Gate before actual review validation",
      ).toBe(true);
      expect(
        trace.emissions.some(
          (e) =>
            e.event.type === "reviews.completed" &&
            e.event.revision === call.revision &&
            e.order < call.startedOrder,
        ),
      ).toBe(true);
    }
    if (call.stage === "builder" && call.revision > 0) {
      const feedback: Finding[] = [];
      for (const role of ["code-review", "qa"] as const) {
        const response = valueBefore(
          role,
          call.revision - 1,
          call.startedOrder,
        );
        if (response && typeof response === "object" && "findings" in response)
          feedback.push(...(response.findings as Finding[]));
      }
      const gate = trace.calls.findLast(
        (c) =>
          c.stage === "quality-gate" &&
          c.revision === call.revision - 1 &&
          c.status === "success" &&
          c.settledOrder! < call.startedOrder,
      );
      if (gate?.result && "ok" in gate.result && gate.result.ok) {
        for (const check of (gate.result.value as QualityGateResult).checks)
          if (!check.passed)
            feedback.push({
              severity: "major",
              message: `Quality gate failed: ${check.name}`,
            });
      }
      expect(
        feedback.some(
          (f) => f.severity === "blocker" || f.severity === "major",
        ),
        "Revision without blocking findings or failed checks",
      ).toBe(true);
      const key = (f: Finding): string => `${f.severity}:${f.message}`;
      expect(call.request!.feedback.map(key).sort()).toEqual(
        feedback.map(key).sort(),
      );
      expect(
        trace.calls.some(
          (c) =>
            c.stage === "quality-gate" &&
            c.revision === call.revision - 1 &&
            c.status === "success" &&
            c.settledOrder! < call.startedOrder,
        ),
        "Revision before prior gate settlement",
      ).toBe(true);
      expect(
        trace.emissions.some(
          (e) =>
            e.event.type === "revision.started" &&
            e.event.revision === call.revision &&
            e.order < call.startedOrder,
        ),
      ).toBe(true);
    }
  }
  for (const call of trace.calls.filter((c) => c.status === "response")) {
    const finish = trace.emissions.find(
      (e) =>
        e.event.type === "attempt.finished" &&
        e.event.operationId === call.request?.operationId &&
        e.event.attempt === call.attempt,
    );
    if (
      finish?.event.type === "attempt.finished" &&
      finish.event.status === "response"
    ) {
      expect(
        checked.has(call.id),
        "Returned response was never independently validated",
      ).toBe(true);
      const v = checked.get(call.id)!;
      expect(v.order).toBeGreaterThan(finish.order);
      expect(
        trace.emissions.filter(
          (e) =>
            e.event.type === "response.validated" &&
            e.event.operationId === call.request?.operationId &&
            e.event.attempt === call.attempt,
        ),
      ).toHaveLength(1);
    }
  }
}

export function assertReviewFailureCancellation(
  trace: FixtureTrace,
  checked: Map<number, ValidationCall>,
): void {
  for (const call of trace.calls.filter(reviewer)) {
    const invalid = checked.get(call.id);
    const expired = call.settledAt! >= operationDeadline(call);
    const failed =
      call.status === "threw" ||
      (failure(call) &&
        (!retryable(call) || call.attempt === policy.maxAttempts));
    if (!failed && !expired && invalid?.result.ok !== false) continue;
    const at =
      invalid?.result.ok === false
        ? invalid.at
        : expired
          ? operationDeadline(call)
          : call.settledAt!;
    const order =
      invalid?.result.ok === false
        ? invalid.order
        : expired && call.abortedOrder !== null
          ? call.abortedOrder
          : call.settledOrder!;
    for (const sibling of trace.calls.filter(
      (c) =>
        reviewer(c) &&
        c.revision === call.revision &&
        c.stage !== call.stage &&
        c.startedOrder < order &&
        c.settledOrder! > order,
    )) {
      expect(
        sibling.abortedAt,
        "Sibling review was not cancelled immediately after task failure",
      ).toBe(at);
      expect(sibling.settledAt).toBe(at);
    }
  }
}

export function assertServiceCounts(
  trace: FixtureTrace,
  scenario: Scenario,
): void {
  expect(trace.calls.filter((c) => c.stage === "acquire")).toHaveLength(
    scenario.acquisitionAttempts ??
      (scenario.preCancelled || Object.hasOwn(scenario, "input") ? 0 : 1),
  );
  const successCycle =
    scenario.status === "ready" ||
    scenario.status === "escalated" ||
    scenario.primaryStatus === "ready";
  const gates =
    scenario.gateAttempts ??
    (successCycle
      ? Array.from({ length: scenario.revisions + 1 }, () => 1)
      : []);
  const actualGates = trace.calls.filter((c) => c.stage === "quality-gate");
  expect(actualGates).toHaveLength(
    gates.reduce((sum, count) => sum + count, 0),
  );
  for (const [revision, count] of gates.entries())
    expect(actualGates.filter((c) => c.revision === revision)).toHaveLength(
      count,
    );
}

export function assertIndependentEvidence(
  rig: FixtureRig,
  scenario: Scenario,
): void {
  const trace = rig.trace;
  assertOperationTiming(trace.calls);
  assertReviewOverlap(trace.calls, [
    ...new Set(trace.calls.filter(reviewer).map((c) => c.revision)),
  ]);
  assertAttemptEvidence(trace);
  const checked = assertValidationEvidence(trace);
  assertStageEvidence(trace, checked);
  assertHumanCancellation(trace);
  assertReviewFailureCancellation(trace, checked);
  assertNoPostStopServices(trace);
  assertServiceCounts(trace, scenario);
  const actualGates = trace.calls.filter(
    (c) =>
      c.stage === "quality-gate" &&
      c.status === "success" &&
      c.settledAt! < operationDeadline(c),
  );
  expect(
    trace.emissions.filter((e) => e.event.type === "gate.completed"),
  ).toHaveLength(actualGates.length);
  for (const gate of actualGates) {
    const events = trace.emissions.filter(
      (e) =>
        e.event.type === "gate.completed" && e.event.revision === gate.revision,
    );
    expect(events).toHaveLength(1);
    expect(events[0]!.order).toBeGreaterThan(gate.settledOrder!);
    expect(events[0]!.at).toBe(gate.settledAt);
    expect(events[0]!.event).toMatchObject({
      result:
        gate.result && "ok" in gate.result && gate.result.ok
          ? gate.result.value
          : undefined,
    });
  }
  const stop = trace.emissions.find(
    (e) => e.event.type === "workflow.stopping",
  );
  if (
    stop?.event.type === "workflow.stopping" &&
    stop.event.outcome.status === "timeout"
  ) {
    const outcome = stop.event.outcome;
    const call = trace.calls.findLast(
      (c) =>
        c.stage === outcome.stage &&
        c.settledAt === operationDeadline(c) &&
        trace.emissions.some(
          (e) =>
            e.event.type === "attempt.started" &&
            e.event.operationId === outcome.operationId &&
            e.event.stage === c.stage &&
            e.event.attempt === c.attempt &&
            e.event.at === c.startedAt &&
            e.order < c.startedOrder,
        ),
    );
    if (outcome.stage === "workflow")
      expect(stop.at).toBe(policy.workflowTimeoutMs);
    else {
      expect(
        call,
        "Operation timeout lacks an actual invocation",
      ).toBeDefined();
      expect(stop.at).toBe(operationDeadline(call!));
    }
  }
  const terminal = trace.emissions.find(
    (e) => e.event.type === "workflow.terminal",
  );
  for (const call of trace.calls)
    expect(call.settledOrder!).toBeLessThan(terminal?.order ?? Infinity);
  const acquired = trace.calls.filter(
    (c) => c.stage === "acquire" && c.status === "success",
  );
  expect(
    trace.emissions.filter((e) => e.event.type === "resource.acquired"),
  ).toHaveLength(acquired.length);
  for (const call of acquired) {
    const event = trace.emissions.find(
      (e) => e.event.type === "resource.acquired",
    );
    expect(event!.order).toBeGreaterThan(call.settledOrder!);
  }
  const cleanup = trace.calls.filter((c) => c.stage === "cleanup");
  expect(cleanup).toHaveLength(acquired.length);
  expect(
    trace.emissions.filter((e) => e.event.type === "resource.release.started"),
  ).toHaveLength(cleanup.length);
  expect(
    trace.emissions.filter((e) => e.event.type === "resource.release.finished"),
  ).toHaveLength(cleanup.length);
  for (const call of cleanup) {
    const start = trace.emissions.find(
      (e) => e.event.type === "resource.release.started",
    )!;
    const end = trace.emissions.find(
      (e) => e.event.type === "resource.release.finished",
    )!;
    expect(start.order).toBeLessThan(call.startedOrder);
    expect(end.order).toBeGreaterThan(call.settledOrder!);
    expect(end.event).toMatchObject({
      ok:
        call.status === "success" && call.settledAt! < operationDeadline(call),
    });
  }
}

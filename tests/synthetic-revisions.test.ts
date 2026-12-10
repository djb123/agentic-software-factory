import { getEventListeners } from "node:events";
import { describe, expect, it, vi } from "vitest";
import {
  planAuto,
  runSyntheticStory,
  syntheticTransientFailureCode,
  type AttemptOutcome,
  type SyntheticClock,
  type SyntheticGate,
  type SyntheticGateResult,
  type SyntheticQualityPolicy,
  type SyntheticRunRequest,
  type SyntheticRunResult,
  type SyntheticWorker,
} from "../src/index.js";
import { autoStory } from "./fixtures/auto-planner.js";
import { higherRiskStory, leanStory } from "./fixtures/synthetic-plan.js";

type WorkerCall = Parameters<SyntheticWorker>[0];
type GateCall = Parameters<SyntheticGate>[0];

class ManualClock implements SyntheticClock {
  time = 0;
  releases = 0;
  readonly alarms = new Set<() => void>();

  now() {
    return this.time;
  }

  schedule(_delay: number, callback: () => void) {
    this.alarms.add(callback);
    return () => {
      expect(this.alarms.delete(callback)).toBe(true);
      this.releases++;
    };
  }
}

function report(
  call: WorkerCall,
  overrides: Partial<AttemptOutcome> = {},
): AttemptOutcome {
  const { runId, assignmentId, attempt, revision, sessionId, assignment } =
    call;
  return {
    schemaVersion: 1,
    runId,
    assignmentId,
    attempt,
    ...(revision !== undefined && { revision }),
    ...(sessionId !== undefined && { sessionId }),
    status: "succeeded",
    usage: { input: 10, cachedInput: 2, output: null },
    findings: [],
    evidence: assignment.responsibilities.flatMap(({ id, evidenceIds }) =>
      evidenceIds.map((evidenceId) => ({
        responsibilityId: id,
        evidenceId,
        artifacts: [{ id: "synthetic-report", version: String(revision) }],
      })),
    ),
    ...overrides,
  };
}

function verifyCorrection(
  call: WorkerCall,
  overrides: Partial<AttemptOutcome> = {},
) {
  return report(call, {
    status: "blocked",
    findings: [{ severity: "major", code: "acceptance-mismatch" }],
    correction: { criterionId: "behavior" },
    ...overrides,
  });
}

function gateReport({
  runId,
  gateId,
  revision,
}: GateCall): SyntheticGateResult {
  return {
    schemaVersion: 1,
    runId,
    gateId,
    revision,
    status: "passed",
    evidence: [{ id: "synthetic-gate-report", version: String(revision) }],
  };
}

function gateCorrection(call: GateCall): SyntheticGateResult {
  return {
    ...gateReport(call),
    status: "failed",
    code: "quality-mismatch",
    correction: { criterionId: "behavior" },
  };
}

function quality(
  overrides: Partial<SyntheticQualityPolicy> = {},
): SyntheticQualityPolicy {
  return {
    gates: [{ id: "structure" }, { id: "behavior" }],
    requestedMaxRevisions: 1,
    authorizedMaxRevisions: 1,
    runGate: gateReport,
    ...overrides,
  };
}

function request(
  overrides: Partial<SyntheticRunRequest> = {},
): SyntheticRunRequest {
  return {
    ...leanStory(),
    runId: "run-30",
    clock: new ManualClock(),
    worker: report,
    quality: quality(),
    ...overrides,
  };
}

function runTrace(result: SyntheticRunResult) {
  const { events } = result;
  expect(events.filter(({ type }) => type === "story.finished")).toEqual([
    events.at(-1),
  ]);
  expect(events.at(-1)).toMatchObject({
    type: "story.finished",
    status: result.status,
  });
  expect(
    events
      .filter((event) => event.type === "attempt.finished")
      .map(({ outcome }) => [
        outcome.assignmentId,
        outcome.attempt,
        outcome.revision,
      ])
      .sort(),
  ).toEqual(
    events
      .filter((event) => event.type === "attempt.started")
      .map(({ assignmentId, attempt, revision }) => [
        assignmentId,
        attempt,
        revision,
      ])
      .sort(),
  );
  expect(
    events
      .filter((event) => event.type === "gate.finished")
      .map(({ gateId, revision }) => [gateId, revision]),
  ).toEqual(
    events
      .filter((event) => event.type === "gate.started")
      .map(({ gateId, revision }) => [gateId, revision]),
  );
  return events;
}

function heldCall<T extends { readonly signal: AbortSignal }>() {
  let arrive!: (call: T) => void;
  let settle!: (value: unknown) => void;
  const entered = new Promise<T>((resolve) => {
    arrive = resolve;
  });
  const release = new Promise<unknown>((resolve) => {
    settle = resolve;
  });
  let cleanup = () => {};
  let aborts = 0;
  return {
    entered,
    complete(value: unknown) {
      cleanup();
      settle(value);
    },
    aborts: () => aborts,
    hold(call: T) {
      const onAbort = () => aborts++;
      call.signal.addEventListener("abort", onAbort);
      cleanup = () => call.signal.removeEventListener("abort", onAbort);
      arrive(call);
      return release;
    },
  };
}

describe("synthetic revision and gate lifecycle", () => {
  it("requires every mandatory gate in order after independent verification", async () => {
    const result = await runSyntheticStory(request());
    expect(result).toMatchObject({
      status: "ready-for-human-review",
      revision: 0,
    });
    expect(runTrace(result).map(({ type }) => type)).toEqual([
      "story.started",
      "attempt.started",
      "attempt.finished",
      "attempt.started",
      "attempt.finished",
      "gate.started",
      "gate.finished",
      "gate.started",
      "gate.finished",
      "story.finished",
    ]);
    expect(
      result.events.filter((event) => event.type === "gate.finished"),
    ).toMatchObject([
      { gateId: "structure", revision: 0, result: { status: "passed" } },
      { gateId: "behavior", revision: 0, result: { status: "passed" } },
    ]);
  });

  it.each(["verification", "gate"] as const)(
    "rebuilds and re-verifies after a correctable %s result",
    async (source) => {
      const worker = vi.fn((call: WorkerCall) =>
        source === "verification" &&
        call.assignmentId === "verify" &&
        call.revision === 0
          ? verifyCorrection(call)
          : report(call),
      );
      const runGate = vi.fn((call: GateCall) =>
        source === "gate" && call.gateId === "behavior" && call.revision === 0
          ? gateCorrection(call)
          : gateReport(call),
      );
      const result = await runSyntheticStory(
        request({ worker, quality: quality({ runGate }) }),
      );
      expect(result).toMatchObject({
        status: "ready-for-human-review",
        revision: 1,
      });
      expect(
        worker.mock.calls.map(([call]) => [
          call.assignmentId,
          call.revision,
          call.attempt,
        ]),
      ).toEqual([
        ["engineering", 0, 1],
        ["verify", 0, 1],
        ["engineering", 1, 2],
        ["verify", 1, 2],
      ]);
      const [initialBuild, initialReview, revisedBuild, revisedReview] =
        worker.mock.calls.map(([call]) => call);
      expect(
        new Set([
          initialBuild?.sessionId,
          initialReview?.sessionId,
          revisedBuild?.sessionId,
          revisedReview?.sessionId,
        ]).size,
      ).toBe(4);
      expect(revisedBuild?.assignment).toEqual(initialBuild?.assignment);
      expect(revisedReview?.assignment).toEqual(initialReview?.assignment);
      expect(revisedBuild?.corrections).toEqual([
        {
          code:
            source === "verification"
              ? "acceptance-mismatch"
              : "quality-mismatch",
          criterionId: "behavior",
          source:
            source === "verification"
              ? {
                  runId: "run-30",
                  assignmentId: "verify",
                  attempt: 1,
                  revision: 0,
                  sessionId: initialReview?.sessionId,
                }
              : { runId: "run-30", gateId: "behavior", revision: 0 },
        },
      ]);
      expect(revisedReview?.corrections).toBeUndefined();
      const expectedGates = [
        ["structure", 1],
        ["behavior", 1],
      ];
      if (source === "gate")
        expectedGates.unshift(["structure", 0], ["behavior", 0]);
      expect(
        runGate.mock.calls.map(([call]) => [call.gateId, call.revision]),
      ).toEqual(expectedGates);
      const events = runTrace(result);
      expect(
        events
          .filter((event) => event.type === "attempt.finished")
          .map(({ outcome }) => outcome.usage),
      ).toEqual(
        Array.from({ length: 4 }, () => ({
          input: 10,
          cachedInput: 2,
          output: null,
        })),
      );
      expect(
        events.filter((event) => event.type === "attempt.retrying"),
      ).toEqual([]);
      expect(
        events.filter((event) => event.type === "revision.started"),
      ).toMatchObject([
        { revision: 1, corrections: revisedBuild?.corrections },
      ]);
    },
  );

  it("runs an authorized Auto proposal through a correction and independent readiness", async () => {
    const fixture = autoStory({ "security-privacy-auth": "present" });
    const auto = planAuto(
      fixture.request,
      fixture.assessment,
      fixture.routing,
      fixture.policy,
      fixture.authorization,
    );
    if (auto.status !== "ready") throw new Error("Expected Auto plan");
    const result = await runSyntheticStory(
      request({
        plan: auto.plan,
        policy: { ...fixture.policy, ...auto.effectiveRequirements },
        authorization: fixture.authorization,
        quality: quality({
          runGate: (call) =>
            call.revision === 0 ? gateCorrection(call) : gateReport(call),
        }),
      }),
    );
    expect(result).toMatchObject({
      status: "ready-for-human-review",
      revision: 1,
    });
    expect(
      runTrace(result).filter(
        (event) =>
          event.type === "attempt.finished" && event.outcome.revision === 1,
      ),
    ).toHaveLength(auto.plan.assignments.length);
  });

  it.each([0, 1])(
    "stops at the explicit revision limit %i",
    async (requestedMaxRevisions) => {
      const runGate = vi.fn(gateCorrection);
      const result = await runSyntheticStory(
        request({ quality: quality({ requestedMaxRevisions, runGate }) }),
      );
      expect(result).toMatchObject({
        status: "blocked",
        revision: requestedMaxRevisions,
        reason: { code: "revision-limit-reached" },
      });
      expect(runGate).toHaveBeenCalledTimes(requestedMaxRevisions + 1);
      runTrace(result);
    },
  );

  it.each([false, true])(
    "preserves the whole-story attempt and retry budget (retry after revision: %s)",
    async (lateRetry) => {
      const worker = vi.fn((call: WorkerCall) => {
        if (
          call.assignmentId === "engineering" &&
          call.revision === Number(lateRetry) &&
          (call.attempt === 1 || lateRetry)
        ) {
          return report(call, {
            status: "failed",
            findings: [
              { severity: "info", code: syntheticTransientFailureCode },
            ],
            evidence: [],
          });
        }
        return report(call);
      });
      const result = await runSyntheticStory(
        request({ worker, quality: quality({ runGate: gateCorrection }) }),
      );
      expect(result).toMatchObject({
        status: "blocked",
        revision: Number(lateRetry),
        reason: {
          assignmentId: "engineering",
          code: lateRetry
            ? "attempt-limit-reached"
            : "revision-attempt-budget-exhausted",
        },
      });
      expect(
        worker.mock.calls.map(([call]) => [call.assignmentId, call.attempt]),
      ).toEqual(
        lateRetry
          ? [
              ["engineering", 1],
              ["verify", 1],
              ["engineering", 2],
            ]
          : [
              ["engineering", 1],
              ["engineering", 2],
              ["verify", 1],
            ],
      );
      expect(
        runTrace(result).filter((event) => event.type === "attempt.retrying"),
      ).toHaveLength(lateRetry ? 0 : 1);
    },
  );

  it("does not allow correction when the criterion has no implementation owner", async () => {
    const { plan, builder, reviewer } = leanStory();
    const changedBuilder = {
      ...builder,
      responsibilities: builder.responsibilities.map((claim) => ({
        ...claim,
        criterionIds: [],
      })),
    };
    const worker = vi.fn((call: WorkerCall) =>
      call.assignmentId === "verify" ? verifyCorrection(call) : report(call),
    );
    const result = await runSyntheticStory(
      request({
        worker,
        plan: { ...plan, assignments: [changedBuilder, reviewer] },
      }),
    );
    expect(result).toMatchObject({
      status: "blocked",
      reason: { code: "invalid-correction", assignmentId: "verify" },
    });
    expect(worker).toHaveBeenCalledTimes(2);
  });
});

it("reruns a separate deliverable writer without forwarding a builder's finding to it", async () => {
  const { plan, builder, reviewer } = leanStory();
  const writer = {
    ...builder,
    id: "notes",
    sessionId: "notes-session",
    skills: [],
    responsibilities: builder.responsibilities.filter(
      ({ id }) => id === "document",
    ),
  };
  const worker = vi.fn((call: WorkerCall) =>
    call.assignmentId === reviewer.id && call.revision === 0
      ? verifyCorrection(call)
      : report(call),
  );
  const result = await runSyntheticStory(
    request({
      plan: {
        ...plan,
        assignments: [
          { ...reviewer, dependsOn: [builder.id, writer.id] },
          {
            ...builder,
            responsibilities: builder.responsibilities.filter(
              ({ id }) => id !== "document",
            ),
          },
          writer,
        ],
      },
      worker,
    }),
  );
  expect(result).toMatchObject({
    status: "ready-for-human-review",
    revision: 1,
  });
  const revised = worker.mock.calls
    .map(([call]) => call)
    .filter(({ revision }) => revision === 1);
  expect(
    revised.map(({ assignmentId, corrections }) => [
      assignmentId,
      corrections?.length,
    ]),
  ).toEqual([
    [builder.id, 1],
    [writer.id, undefined],
    [reviewer.id, undefined],
  ]);
});

describe("quality mode rejects untrusted or incomplete data", () => {
  it.each([
    ["empty", { gates: [] }, "invalid-quality-policy"],
    [
      "duplicate",
      { gates: [{ id: "same" }, { id: "same" }] },
      "invalid-quality-policy",
    ],
    [
      "invalid ID",
      { gates: [{ id: "raw diagnostics!" }] },
      "invalid-quality-policy",
    ],
    ["negative", { requestedMaxRevisions: -1 }, "invalid-quality-policy"],
    ["unauthorized", { requestedMaxRevisions: 2 }, "invalid-quality-policy"],
    [
      "unrepresentable",
      { requestedMaxRevisions: 4, authorizedMaxRevisions: 4 },
      "unsupported-quality-limits",
    ],
    [
      "too many gates",
      { gates: Array.from({ length: 9 }, (_, n) => ({ id: "gate-" + n })) },
      "unsupported-quality-limits",
    ],
  ] as const)(
    "rejects a %s policy before work",
    async (_label, overrides, code) => {
      const worker = vi.fn(report);
      const runGate = vi.fn(gateReport);
      const result = await runSyntheticStory(
        request({ worker, quality: quality({ ...overrides, runGate }) }),
      );
      expect(result).toMatchObject({ status: "blocked", reason: { code } });
      expect(runTrace(result)).toHaveLength(1);
      expect(worker).not.toHaveBeenCalled();
      expect(runGate).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["missing", () => undefined, "malformed-gate-result"],
    [
      "missing evidence",
      (call: GateCall) => ({ ...gateReport(call), evidence: [] }),
      "malformed-gate-result",
    ],
    [
      "duplicate evidence",
      (call: GateCall) => ({
        ...gateReport(call),
        evidence: [...gateReport(call).evidence, ...gateReport(call).evidence],
      }),
      "malformed-gate-result",
    ],
    [
      "skipped",
      (call: GateCall) => ({ ...gateReport(call), status: "skipped" }),
      "malformed-gate-result",
    ],
    [
      "foreign run",
      (call: GateCall) => ({ ...gateReport(call), runId: "other-run" }),
      "gate-identity-mismatch",
    ],
    [
      "undeclared gate",
      (call: GateCall) => ({ ...gateReport(call), gateId: "other-gate" }),
      "gate-identity-mismatch",
    ],
    [
      "wrong revision",
      (call: GateCall) => ({ ...gateReport(call), revision: 3 }),
      "gate-identity-mismatch",
    ],
    [
      "security failure",
      (call: GateCall) => ({
        ...gateCorrection(call),
        code: "security-violation",
      }),
      "invalid-correction",
    ],
    [
      "unapproved criterion",
      (call: GateCall) => ({
        ...gateCorrection(call),
        correction: { criterionId: "other" },
      }),
      "invalid-correction",
    ],
    [
      "noncorrectable failure",
      (call: GateCall) => ({
        ...gateReport(call),
        status: "failed",
        code: "quality-mismatch",
      }),
      "gate-failed",
    ],
    [
      "exception",
      () => {
        throw new Error("do not echo");
      },
      "gate-exception",
    ],
  ] as const)("blocks on a %s gate result", async (_label, runGate, code) => {
    const result = await runSyntheticStory(
      request({ quality: quality({ runGate }) }),
    );
    expect(result).toMatchObject({
      status: "blocked",
      revision: 0,
      reason: { code },
    });
    expect(
      runTrace(result).filter((event) => event.type === "gate.started"),
    ).toHaveLength(1);
    expect(JSON.stringify(result)).not.toContain("do not echo");
  });

  it.each(["same-cycle gate", "old gate", "old verification"] as const)(
    "rejects replay of %s",
    async (replay) => {
      let earlierGate: SyntheticGateResult | undefined;
      let earlierVerification: AttemptOutcome | undefined;
      const worker: SyntheticWorker = (call) => {
        if (call.assignmentId !== "verify") return report(call);
        if (call.revision === 0) {
          earlierVerification = report(call);
          return earlierVerification;
        }
        return replay === "old verification"
          ? earlierVerification
          : report(call);
      };
      const runGate: SyntheticGate = (call) => {
        if (call.revision === 0 && call.gateId === "structure") {
          earlierGate = gateReport(call);
          return earlierGate;
        }
        if (call.revision === 0 && replay !== "same-cycle gate")
          return gateCorrection(call);
        return earlierGate;
      };
      const result = await runSyntheticStory(
        request({ worker, quality: quality({ runGate }) }),
      );
      expect(result).toMatchObject({
        status: "blocked",
        revision: replay === "same-cycle gate" ? 0 : 1,
        reason: {
          code:
            replay === "old verification"
              ? "outcome-identity-mismatch"
              : "gate-identity-mismatch",
        },
      });
      runTrace(result);
    },
  );

  it.each([
    [
      "missing verification evidence",
      (call: WorkerCall) => report(call, { evidence: [] }),
      "missing-evidence",
    ],
    [
      "duplicate verification evidence",
      (call: WorkerCall) =>
        report(call, {
          evidence: [...report(call).evidence, ...report(call).evidence],
        }),
      "malformed-outcome",
    ],
    [
      "wrong verifier session",
      (call: WorkerCall) => report(call, { sessionId: "other-session" }),
      "outcome-identity-mismatch",
    ],
    [
      "worker exception",
      () => {
        throw new Error("raw diagnostic");
      },
      "worker-exception",
    ],
    [
      "ordinary major finding",
      (call: WorkerCall) =>
        report(call, {
          findings: [{ severity: "major", code: "acceptance-mismatch" }],
        }),
      "blocking-findings",
    ],
    [
      "blocker mixed with a correction",
      (call: WorkerCall) =>
        verifyCorrection(call, {
          findings: [
            { severity: "major", code: "acceptance-mismatch" },
            { severity: "blocker", code: "unauthorized-change" },
          ],
        }),
      "invalid-correction",
    ],
    [
      "correction without evidence",
      (call: WorkerCall) => verifyCorrection(call, { evidence: [] }),
      "missing-evidence",
    ],
  ] as const)("never revises on %s", async (_label, verify, code) => {
    const runGate = vi.fn(gateReport);
    const worker: SyntheticWorker = (call) =>
      call.assignmentId === "verify" ? verify(call) : report(call);
    const result = await runSyntheticStory(
      request({ worker, quality: quality({ runGate }) }),
    );
    expect(result).toMatchObject({
      status: "blocked",
      revision: 0,
      reason: { code },
    });
    expect(runGate).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("raw diagnostic");
    runTrace(result);
  });

  it("does not let a builder classify its own result as a correction", async () => {
    const result = await runSyntheticStory(
      request({ worker: verifyCorrection }),
    );
    expect(result).toMatchObject({
      status: "blocked",
      revision: 0,
      reason: { code: "invalid-correction", assignmentId: "engineering" },
    });
  });
});

describe("revision stop, ownership and races", () => {
  it.each(["cancel", "deadline", "equal"] as const)(
    "joins an owned gate on %s and ignores its late pass",
    async (stop) => {
      const clock = new ManualClock();
      const caller = new AbortController();
      const gate = heldCall<GateCall>();
      const runGate = vi.fn(gate.hold);
      const run = runSyntheticStory(
        request({
          clock,
          signal: caller.signal,
          quality: quality({ runGate }),
        }),
      );
      const call = await gate.entered;
      expect(getEventListeners(caller.signal, "abort")).toHaveLength(1);
      if (stop !== "cancel") clock.time = 30_000;
      if (stop === "deadline") {
        for (const callback of [...clock.alarms]) callback();
      } else {
        caller.abort();
      }
      expect(gate.aborts()).toBe(1);
      expect(getEventListeners(call.signal, "abort")).toHaveLength(1);
      gate.complete(gateReport(call));
      const result = await run;
      const code = stop === "cancel" ? "human-cancelled" : "deadline-exceeded";
      expect(result).toMatchObject({
        status: stop === "cancel" ? "cancelled" : "blocked",
        reason: { code },
      });
      expect(
        runTrace(result).filter((event) => event.type === "gate.finished"),
      ).toMatchObject([{ reason: code }]);
      expect(runGate).toHaveBeenCalledTimes(1);
      expect(clock.alarms.size).toBe(0);
      expect(clock.releases).toBe(1);
      expect(getEventListeners(call.signal, "abort")).toEqual([]);
      expect(getEventListeners(caller.signal, "abort")).toEqual([]);
    },
  );

  it.each([
    "transition-cancel",
    "transition-equality",
    "correction-cancel",
    "correction-deadline",
  ] as const)(
    "preserves the original stop and deadline at %s",
    async (mode) => {
      const clock = new ManualClock();
      const caller = new AbortController();
      const gate = heldCall<GateCall>();
      const builder = heldCall<WorkerCall>();
      const worker = vi.fn((call: WorkerCall) =>
        call.revision === 1 ? builder.hold(call) : report(call),
      );
      const run = runSyntheticStory(
        request({
          clock,
          signal: caller.signal,
          worker,
          quality: quality({ runGate: gate.hold }),
        }),
      );
      const gateCall = await gate.entered;
      clock.time = 29_999;
      gate.complete(gateCorrection(gateCall));
      const reachedCorrection = mode.startsWith("correction");
      const cancel = mode.endsWith("cancel");
      if (reachedCorrection) {
        const buildCall = await builder.entered;
        if (cancel) caller.abort();
        else {
          clock.time = 30_000;
          for (const callback of [...clock.alarms]) callback();
        }
        expect(builder.aborts()).toBe(1);
        builder.complete(
          report(buildCall, {
            usage: { input: 0, cachedInput: 0, output: null },
          }),
        );
      } else {
        // Gate settlement processes the correctable result before this microtask.
        // The next cycle's admission must still observe cancellation/equality.
        queueMicrotask(() => {
          if (cancel) caller.abort();
          else clock.time = 30_000;
        });
      }
      const result = await run;
      const code = cancel ? "human-cancelled" : "deadline-exceeded";
      expect(result).toMatchObject({
        revision: Number(reachedCorrection),
        reason: { code },
      });
      const events = runTrace(result);
      expect(events).toContainEqual(
        expect.objectContaining({
          type: "gate.finished",
          reason: "correction-requested",
        }),
      );
      expect(
        events.filter((event) => event.type === "revision.started"),
      ).toHaveLength(Number(reachedCorrection));
      expect(worker).toHaveBeenCalledTimes(2 + Number(reachedCorrection));
      if (reachedCorrection) {
        expect(events).toContainEqual(
          expect.objectContaining({
            type: "attempt.finished",
            reason: code,
            outcome: expect.objectContaining({
              revision: 1,
              evidence: [],
              usage: { input: 0, cachedInput: 0, output: null },
            }),
          }),
        );
      }
      expect(clock.alarms.size).toBe(0);
      expect(clock.releases).toBe(1);
      expect(getEventListeners(caller.signal, "abort")).toEqual([]);
    },
  );

  it.each([true, false])(
    "a terminal sibling beats a correction (correction observed first: %s)",
    async (correctionFirst) => {
      const fixture = higherRiskStory();
      const primary = heldCall<WorkerCall>();
      const specialist = heldCall<WorkerCall>();
      const worker = vi.fn((call: WorkerCall) => {
        if (call.assignmentId === "verify") return primary.hold(call);
        if (call.assignmentId === "assignment-security-review")
          return specialist.hold(call);
        return report(call);
      });
      const runGate = vi.fn(gateReport);
      const run = runSyntheticStory(
        request({
          ...fixture,
          plan: {
            ...fixture.plan,
            assignments: [
              fixture.builder,
              fixture.reviewer,
              ...fixture.specialistAssignments.map((assignment) => ({
                ...assignment,
                dependsOn: [fixture.builder.id],
              })),
            ],
            effectiveLimits: {
              ...fixture.plan.effectiveLimits,
              maxConcurrency: 2,
            },
          },
          worker,
          quality: quality({ runGate }),
        }),
      );
      const [review, security] = await Promise.all([
        primary.entered,
        specialist.entered,
      ]);
      const blocker = report(security, {
        status: "blocked",
        findings: [{ severity: "blocker", code: "security-violation" }],
      });
      if (correctionFirst) {
        primary.complete(verifyCorrection(review));
        await Promise.resolve();
        expect(specialist.aborts()).toBe(0);
        specialist.complete(blocker);
      } else {
        specialist.complete(blocker);
        await new Promise<void>((resolve) =>
          review.signal.addEventListener("abort", () => resolve(), {
            once: true,
          }),
        );
        primary.complete(verifyCorrection(review));
      }
      const result = await run;
      expect(result).toMatchObject({
        status: "blocked",
        revision: 0,
        reason: { code: "worker-blocked", assignmentId: security.assignmentId },
      });
      expect(runGate).not.toHaveBeenCalled();
      expect(worker.mock.calls.map(([call]) => call.assignmentId)).toEqual([
        "engineering",
        "verify",
        "assignment-security-review",
      ]);
      expect(runTrace(result)).toContainEqual(
        expect.objectContaining({
          type: "attempt.finished",
          reason: correctionFirst ? "correction-requested" : "sibling-stopped",
          outcome: expect.objectContaining({ assignmentId: "verify" }),
        }),
      );
      expect(getEventListeners(review.signal, "abort")).toEqual([]);
      expect(getEventListeners(security.signal, "abort")).toEqual([]);
    },
  );

  it("snapshots the gate configuration and isolates two overlapping runs", async () => {
    const clock = new ManualClock();
    const caller = new AbortController();
    const gate = heldCall<GateCall>();
    const gates = [{ id: "original" }];
    const policy = quality({ gates, runGate: gate.hold });
    const first = runSyntheticStory(
      request({
        runId: "first",
        clock,
        signal: caller.signal,
        quality: policy,
        worker: (call) => {
          gates[0]!.id = "changed";
          gates.push({ id: "late" });
          return report(call);
        },
      }),
    );
    const held = await gate.entered;
    expect(held.gateId).toBe("original");
    const second = runSyntheticStory(request({ runId: "second", clock }));
    caller.abort();
    expect(gate.aborts()).toBe(1);
    gate.complete(gateCorrection(held));
    const [cancelled, ready] = await Promise.all([first, second]);
    expect(cancelled).toMatchObject({
      runId: "first",
      status: "cancelled",
      revision: 0,
    });
    expect(ready).toMatchObject({
      runId: "second",
      status: "ready-for-human-review",
      revision: 0,
    });
    expect(runTrace(cancelled)).toHaveLength(8);
    expect(runTrace(ready)).toHaveLength(10);
    expect(clock.alarms.size).toBe(0);
    expect(clock.releases).toBe(2);
    expect(getEventListeners(caller.signal, "abort")).toEqual([]);
  });
});

import { getEventListeners } from "node:events";
import { describe, expect, it, vi } from "vitest";
import {
  planAuto,
  runSyntheticStory,
  syntheticTransientFailureCode,
  type Assignment,
  type AttemptOutcome,
  type SyntheticClock,
  type SyntheticRunRequest,
  type SyntheticRunResult,
  type SyntheticWorker,
} from "../src/index.js";
import { autoStory } from "./fixtures/auto-planner.js";
import { higherRiskStory, leanStory } from "./fixtures/synthetic-plan.js";

type WorkerCall = Parameters<SyntheticWorker>[0];

class ManualClock implements SyntheticClock {
  time = 0;
  readonly scheduled = new Map<() => void, number>();
  releases = 0;

  now() {
    return this.time;
  }

  schedule(delayMs: number, callback: () => void) {
    this.scheduled.set(callback, this.time + delayMs);
    return () => {
      expect(this.scheduled.delete(callback)).toBe(true);
      this.releases++;
    };
  }

  fireDue() {
    for (const [callback, due] of this.scheduled) {
      if (due <= this.time) callback();
    }
  }
}

// Observe a full Promise turn without advancing the clock. Tests put the next
// settlement/time advance behind an assertion of the worker state they need.
function checkpoint() {
  return new Promise<void>((resolve) => setImmediate(resolve));
}

function outcome(
  call: WorkerCall,
  overrides: Partial<AttemptOutcome> = {},
): AttemptOutcome {
  const { runId, assignmentId, attempt, assignment } = call;
  return {
    schemaVersion: 1,
    runId,
    assignmentId,
    attempt,
    status: "succeeded",
    usage: { input: 10, cachedInput: 3, output: null },
    findings: [],
    evidence: assignment.responsibilities.flatMap(({ id, evidenceIds }) =>
      evidenceIds.map((evidenceId) => ({
        responsibilityId: id,
        evidenceId,
        artifacts: [{ id: "fixture-report", version: "1" }],
      })),
    ),
    ...overrides,
  };
}

function transient(call: WorkerCall) {
  return outcome(call, {
    status: "failed",
    findings: [{ severity: "info", code: syntheticTransientFailureCode }],
    evidence: [],
  });
}

function simulate() {
  const calls: {
    request: WorkerCall;
    aborts: number;
    settled: boolean;
    complete: (value: unknown) => void;
  }[] = [];
  let peak = 0;
  const worker: SyntheticWorker = (request) => {
    const promise = new Promise<unknown>((complete) => {
      calls.push({ request, aborts: 0, settled: false, complete });
    });
    const call = calls.at(-1);
    if (!call) throw new Error("Expected a registered call");
    peak = Math.max(peak, calls.filter(({ settled }) => !settled).length);
    const onAbort = () => {
      call.aborts++;
    };
    request.signal.addEventListener("abort", onAbort);
    return promise.finally(() => {
      request.signal.removeEventListener("abort", onAbort);
      call.settled = true;
    });
  };
  return {
    worker,
    calls,
    peak: () => peak,
    ids: () => calls.map(({ request }) => request.assignmentId),
    call(index: number) {
      const call = calls[index];
      if (!call) throw new Error("Expected simulated worker to have started");
      return call;
    },
  };
}

function request(
  overrides: Partial<SyntheticRunRequest> = {},
): SyntheticRunRequest {
  return {
    ...leanStory(),
    runId: "run-28",
    worker: outcome,
    clock: new ManualClock(),
    ...overrides,
  };
}

function terminal(result: SyntheticRunResult) {
  const events = result.events.filter(({ type }) => type === "story.finished");
  expect(events).toHaveLength(1);
  expect(result.events.at(-1)).toBe(events[0]);
  expect(events[0]).toMatchObject({
    runId: result.runId,
    status: result.status,
  });
  if (result.status !== "ready-for-human-review") {
    expect(events[0]).toMatchObject({ reason: result.reason });
  }
  return events[0];
}

function finished(result: SyntheticRunResult) {
  return result.events.filter((event) => event.type === "attempt.finished");
}

function forkStory() {
  const {
    plan,
    policy,
    authorization,
    builder,
    reviewer,
    specialistAssignments,
  } = higherRiskStory();
  const docs: Assignment = {
    ...builder,
    id: "docs",
    sessionId: "docs-session",
    responsibilities: builder.responsibilities.filter(
      ({ id }) => id === "document",
    ),
    skills: [],
  };
  return {
    policy,
    authorization,
    plan: {
      ...plan,
      assignments: [
        { ...reviewer, dependsOn: [builder.id, docs.id] },
        {
          ...builder,
          responsibilities: builder.responsibilities.filter(
            ({ id }) => id !== "document",
          ),
        },
        docs,
        ...specialistAssignments,
      ],
      effectiveLimits: { ...plan.effectiveLimits, maxConcurrency: 2 },
    },
  };
}

describe("synthetic plan admission and verification", () => {
  it("runs a lean story with one event per transition and retains unavailable usage", async () => {
    const result = await runSyntheticStory(request());
    expect(result.status).toBe("ready-for-human-review");
    expect(result.events.map(({ type }) => type)).toEqual([
      "story.started",
      "attempt.started",
      "attempt.finished",
      "attempt.started",
      "attempt.finished",
      "story.finished",
    ]);
    expect(
      finished(result).map(({ outcome }) => [
        outcome.assignmentId,
        outcome.usage,
      ]),
    ).toEqual([
      ["engineering", { input: 10, cachedInput: 3, output: null }],
      ["verify", { input: 10, cachedInput: 3, output: null }],
    ]);
    terminal(result);
  });

  it("runs an Auto plan only with caller-owned Auto requirements and baseline coverage", async () => {
    const fixture = autoStory({
      "customer-facing": "present",
      "security-privacy-auth": "present",
    });
    const auto = planAuto(
      fixture.request,
      fixture.assessment,
      fixture.routing,
      fixture.policy,
      fixture.authorization,
    );
    expect(auto.status).toBe("ready");
    if (auto.status !== "ready") throw new Error("Expected Auto plan");
    const policy = { ...fixture.policy, ...auto.effectiveRequirements };
    expect(policy.requiredResponsibilities).toEqual(
      expect.arrayContaining(
        fixture.policy.requiredResponsibilities.map(({ id }) =>
          expect.objectContaining({ id }),
        ),
      ),
    );
    const result = await runSyntheticStory(
      request({
        plan: auto.plan,
        policy,
        authorization: fixture.authorization,
      }),
    );
    expect(result.status).toBe("ready-for-human-review");
    expect(
      finished(result).flatMap(({ outcome }) =>
        outcome.evidence.map(({ responsibilityId }) => responsibilityId),
      ),
    ).toEqual(
      expect.arrayContaining([
        "implement",
        "qa",
        "code-review",
        "ui-review",
        "ux-review",
        "security-review",
      ]),
    );

    const worker = vi.fn(outcome);
    const reduced = {
      ...auto.plan,
      assignments: auto.plan.assignments.filter(
        ({ responsibilities }) =>
          !responsibilities.some(({ id }) => id === "security-review"),
      ),
    };
    expect(
      await runSyntheticStory(
        request({
          plan: reduced,
          policy,
          authorization: fixture.authorization,
          worker,
        }),
      ),
    ).toMatchObject({
      status: "blocked",
      reason: {
        code: "invalid-plan",
        validation: { code: "missing-responsibility" },
      },
    });
    expect(worker).not.toHaveBeenCalled();
  });

  it("starts eligible roots in plan order, caps concurrency and waits for every deliverable writer", async () => {
    const sim = simulate();
    const run = runSyntheticStory(
      request({ ...forkStory(), worker: sim.worker }),
    );
    expect(sim.ids()).toEqual(["engineering", "docs"]);
    sim.call(0).complete(outcome(sim.call(0).request));
    await checkpoint();
    expect(sim.call(0).settled).toBe(true);
    expect(sim.ids()).toEqual(["engineering", "docs"]);
    sim.call(1).complete(outcome(sim.call(1).request));
    await checkpoint();
    expect(sim.ids()).toEqual(["engineering", "docs", "verify"]);
    sim.call(2).complete(outcome(sim.call(2).request));
    await checkpoint();
    expect(sim.ids()).toEqual([
      "engineering",
      "docs",
      "verify",
      "assignment-security-review",
      "assignment-ui-review",
    ]);
    sim.call(4).complete(outcome(sim.call(4).request));
    await checkpoint();
    expect(sim.ids().at(-1)).toBe("assignment-ux-review");
    sim.call(5).complete(outcome(sim.call(5).request));
    sim.call(3).complete(outcome(sim.call(3).request));
    const result = await run;
    expect(result.status).toBe("ready-for-human-review");
    expect(sim.peak()).toBe(2);
    terminal(result);
  });

  it("rejects a separate authorized deliverable writer after review (R1)", async () => {
    const fixture = forkStory();
    const plan = {
      ...fixture.plan,
      assignments: fixture.plan.assignments.map((assignment) =>
        assignment.id === "verify"
          ? { ...assignment, dependsOn: ["engineering"] }
          : assignment.id === "docs"
            ? { ...assignment, dependsOn: ["verify"] }
            : assignment,
      ),
    };
    const worker = vi.fn(outcome);
    const result = await runSyntheticStory(
      request({ ...fixture, plan, worker }),
    );
    expect(result).toMatchObject({
      status: "blocked",
      reason: {
        code: "invalid-plan",
        validation: { code: "premature-review" },
      },
    });
    expect(worker).not.toHaveBeenCalled();
    terminal(result);
  });

  it("snapshots checked assignments, permission intents and limits before any worker call", async () => {
    const fixture = structuredClone(leanStory());
    const sim = simulate();
    const clock = new ManualClock();
    const run = runSyntheticStory(
      request({ ...fixture, clock, worker: sim.worker }),
    );
    expect(sim.ids()).toEqual(["engineering"]);
    Object.assign(fixture.plan.effectiveLimits, {
      maxAttemptsPerAssignment: 1,
      maxDurationMs: 1,
    });
    Object.assign(fixture.reviewer, {
      dependsOn: [],
      permissions: [{ scopeId: "feature", permissionId: "publish" }],
    });
    Object.assign(fixture.authorization, { permissionGrants: [] });
    Object.assign(fixture.policy, { requiredResponsibilities: [] });
    Object.assign(sim.call(0).request.assignment, {
      id: "tampered",
      responsibilities: [],
    });
    clock.time = 5;
    sim.call(0).complete(transient(sim.call(0).request));
    await checkpoint();
    expect(sim.ids()).toEqual(["engineering", "engineering"]);
    expect(sim.call(1).request.assignment.id).toBe("engineering");
    sim.call(1).complete(outcome(sim.call(1).request));
    await checkpoint();
    expect(sim.ids().at(-1)).toBe("verify");
    expect(sim.call(2).request.assignment).toMatchObject({
      dependsOn: ["engineering"],
      permissions: [{ scopeId: "feature", permissionId: "read" }],
    });
    sim.call(2).complete(outcome(sim.call(2).request));
    expect((await run).status).toBe("ready-for-human-review");
  });

  it.each([
    {
      name: "invalid proposal",
      override: { plan: { schemaVersion: 1, raw: "private" } },
      code: "invalid-plan",
      detail: "malformed-plan",
    },
    {
      name: "missing approval",
      override: { authorization: null },
      code: "invalid-plan",
      detail: "missing-approval",
    },
    {
      name: "approval for a different story revision",
      override: {
        authorization: {
          ...leanStory().authorization,
          workItem: {
            ...leanStory().authorization.workItem,
            source: {
              ...leanStory().authorization.workItem.source,
              revision: "old-revision",
            },
          },
        },
      },
      code: "invalid-plan",
      detail: "approval-mismatch",
    },
    {
      name: "malformed approval",
      override: { authorization: {} as SyntheticRunRequest["authorization"] },
      code: "invalid-authorization",
    },
    {
      name: "missing policy",
      override: { policy: null },
      code: "missing-policy",
    },
    {
      name: "invalid ID",
      override: { runId: "unbounded".repeat(30) },
      code: "invalid-run-id",
    },
  ])(
    "rejects $name without acquiring work or scheduling a timer",
    async ({ override, code, detail }) => {
      const worker = vi.fn(outcome);
      const clock = new ManualClock();
      const result = await runSyntheticStory(
        request({ ...override, worker, clock }),
      );
      expect(result).toMatchObject({ status: "blocked", reason: { code } });
      if (detail)
        expect(result).toMatchObject({
          reason: { validation: { code: detail } },
        });
      if (code === "invalid-run-id") expect(result.runId).toBeNull();
      expect(result.events).toHaveLength(1);
      expect(worker).not.toHaveBeenCalled();
      expect(clock.scheduled.size).toBe(0);
      terminal(result);
    },
  );

  it.each([
    ["maxAttemptsPerAssignment", 0, "invalid-plan"],
    ["maxDurationMs", Infinity, "invalid-plan"],
    ["maxConcurrency", Number.MAX_SAFE_INTEGER + 1, "invalid-plan"],
    ["maxDurationMs", 2_147_483_648, "unsupported-limits"],
    ["maxAttemptsPerAssignment", 129, "unsupported-limits"],
    ["maxConcurrency", 65, "unsupported-limits"],
  ] as const)(
    "rejects %s = %s without clamping",
    async (field, value, code) => {
      const fixture = leanStory();
      const limits = { ...fixture.plan.effectiveLimits, [field]: value };
      const plan = {
        ...fixture.plan,
        requestedLimits: limits,
        effectiveLimits: limits,
      };
      const worker = vi.fn(outcome);
      const result = await runSyntheticStory(
        request({
          ...fixture,
          plan,
          authorization:
            code === "invalid-plan"
              ? fixture.authorization
              : { ...fixture.authorization, maxLimits: limits },
          worker,
        }),
      );
      expect(result).toMatchObject({ status: "blocked", reason: { code } });
      expect(worker).not.toHaveBeenCalled();
    },
  );

  it("rejects an absolute deadline that would overflow safe clock arithmetic", async () => {
    const clock = new ManualClock();
    clock.time = Number.MAX_SAFE_INTEGER;
    const worker = vi.fn(outcome);
    expect(await runSyntheticStory(request({ clock, worker }))).toMatchObject({
      status: "blocked",
      reason: { code: "unsupported-clock" },
    });
    expect(worker).not.toHaveBeenCalled();
    expect(clock.scheduled.size).toBe(0);
  });
});

describe("attempt boundary and retry policy", () => {
  it("retries one explicit transient failure immediately and retains both usage records", async () => {
    const worker: SyntheticWorker = (call) =>
      call.assignmentId === "engineering" && call.attempt === 1
        ? transient(call)
        : outcome(call);
    const result = await runSyntheticStory(request({ worker }));
    expect(result.status).toBe("ready-for-human-review");
    expect(
      result.events.filter(({ type }) => type === "attempt.retrying"),
    ).toMatchObject([
      { runId: "run-28", assignmentId: "engineering", attempt: 2 },
    ]);
    expect(
      finished(result).map(({ outcome, reason }) => [
        outcome.attempt,
        reason,
        outcome.usage,
      ]),
    ).toEqual([
      [1, "transient-failure", { input: 10, cachedInput: 3, output: null }],
      [2, undefined, { input: 10, cachedInput: 3, output: null }],
      [1, undefined, { input: 10, cachedInput: 3, output: null }],
    ]);
    terminal(result);
  });

  it.each([1, 2, 3])(
    "enforces the exact effective attempt ceiling %s",
    async (maxAttemptsPerAssignment) => {
      const fixture = leanStory();
      const limits = {
        ...fixture.plan.effectiveLimits,
        maxAttemptsPerAssignment,
      };
      const result = await runSyntheticStory(
        request({
          plan: {
            ...fixture.plan,
            requestedLimits: limits,
            effectiveLimits: limits,
          },
          authorization: { ...fixture.authorization, maxLimits: limits },
          worker: transient,
        }),
      );
      expect(finished(result).map(({ outcome }) => outcome.attempt)).toEqual(
        Array.from(
          { length: maxAttemptsPerAssignment },
          (_, index) => index + 1,
        ),
      );
      expect(result).toMatchObject({
        status: "blocked",
        reason: {
          code: "attempt-limit-reached",
          assignmentId: "engineering",
          attempt: maxAttemptsPerAssignment,
        },
      });
      terminal(result);
    },
  );

  const secret = "private worker exception detail";
  it.each<{ code: string; worker: SyntheticWorker }>([
    {
      code: "worker-exception",
      worker: () => {
        throw new Error(secret);
      },
    },
    {
      code: "worker-exception",
      worker: () => Promise.reject(new Error(secret)),
    },
    {
      code: "worker-failed",
      worker: (call) => outcome(call, { status: "failed" }),
    },
    {
      code: "worker-blocked",
      worker: (call) => outcome(call, { status: "blocked" }),
    },
    {
      code: "worker-timed-out",
      worker: (call) => outcome(call, { status: "timed-out" }),
    },
    {
      code: "unsolicited-cancellation",
      worker: (call) =>
        outcome(call, {
          status: "cancelled",
          findings: [
            { severity: "blocker", code: "reported-during-cancellation" },
          ],
        }),
    },
    {
      code: "outcome-identity-mismatch",
      worker: (call) => outcome(call, { runId: "other-run" }),
    },
    {
      code: "outcome-identity-mismatch",
      worker: (call) => outcome(call, { assignmentId: "verify" }),
    },
    {
      code: "outcome-identity-mismatch",
      worker: (call) => outcome(call, { attempt: 2 }),
    },
    {
      code: "malformed-outcome",
      worker: (call) => ({ ...transient(call), raw: secret }),
    },
    {
      code: "malformed-outcome",
      worker: (call) =>
        outcome(call, { usage: { input: 1, cachedInput: 2, output: null } }),
    },
    {
      code: "malformed-outcome",
      worker: (call) =>
        outcome(call, {
          evidence: [
            {
              responsibilityId: "implement",
              evidenceId: "patch",
              artifacts: [],
            },
          ],
        }),
    },
    {
      code: "outcome-too-large",
      worker: (call) =>
        outcome(call, {
          findings: Array.from({ length: 65 }, () => ({
            severity: "info",
            code: "fixture-note",
          })),
        }),
    },
    {
      code: "missing-evidence",
      worker: (call) =>
        outcome(call, { evidence: outcome(call).evidence.slice(1) }),
    },
    {
      code: "undeclared-evidence",
      worker: (call) =>
        outcome(call, {
          status: "failed",
          evidence: [
            {
              responsibilityId: "qa",
              evidenceId: "acceptance-results",
              artifacts: [{ id: "report", version: "1" }],
            },
          ],
        }),
    },
  ])(
    "blocks with $code without blind retry or leaking raw diagnostics",
    async ({ code, worker }) => {
      const result = await runSyntheticStory(request({ worker }));
      expect(result).toMatchObject({
        status: "blocked",
        reason: { code, assignmentId: "engineering", attempt: 1 },
      });
      expect(finished(result)).toHaveLength(1);
      expect(JSON.stringify(result)).not.toContain(secret);
      if (code === "outcome-identity-mismatch")
        expect(finished(result)[0]?.outcome.usage).toEqual({
          input: null,
          cachedInput: null,
          output: null,
        });
      terminal(result);
    },
  );

  it.each(["major", "blocker"] as const)(
    "blocks on a verifier's %s finding even with complete success metadata",
    async (severity) => {
      const result = await runSyntheticStory(
        request({
          worker: (call) =>
            outcome(call, {
              findings:
                call.assignmentId === "verify"
                  ? [{ severity, code: "verification-rejected" }]
                  : [],
            }),
        }),
      );
      expect(result).toMatchObject({
        status: "blocked",
        reason: { code: "blocking-findings", assignmentId: "verify" },
      });
      expect(finished(result).at(-1)?.outcome).toMatchObject({
        status: "blocked",
        findings: [{ severity, code: "verification-rejected" }],
      });
      expect(finished(result)).toHaveLength(2);
      terminal(result);
    },
  );

  it("does not retry a mixed or ambiguous transient classification", async () => {
    const result = await runSyntheticStory(
      request({
        worker: (call) =>
          outcome(call, {
            ...transient(call),
            findings: [
              { severity: "minor", code: "other-failure" },
              ...transient(call).findings,
            ],
          }),
      }),
    );
    expect(result).toMatchObject({
      status: "blocked",
      reason: { code: "worker-failed" },
    });
    expect(finished(result)).toHaveLength(1);
  });
});

describe("run-local lifecycle and timing", () => {
  it("does not attach listeners or start work on pre-cancel", async () => {
    const signal = AbortSignal.abort("private reason");
    const worker = vi.fn(outcome);
    const clock = new ManualClock();
    const result = await runSyntheticStory(request({ signal, clock, worker }));
    expect(result).toMatchObject({
      status: "cancelled",
      reason: { code: "human-cancelled" },
    });
    expect(result.events.map(({ type }) => type)).toEqual([
      "story.started",
      "story.finished",
    ]);
    expect(worker).not.toHaveBeenCalled();
    expect(getEventListeners(signal, "abort")).toHaveLength(0);
    expect(clock.scheduled.size).toBe(0);
    expect(JSON.stringify(result)).not.toContain("private reason");
    terminal(result);
  });

  it("aborts and joins only its own active workers and ignores their late success", async () => {
    const sim = simulate();
    const human = new AbortController();
    const shared = new ManualClock();
    let resolved = false;
    const first = runSyntheticStory(
      request({
        ...forkStory(),
        runId: "first",
        worker: sim.worker,
        clock: shared,
        signal: human.signal,
      }),
    ).then((result) => {
      resolved = true;
      return result;
    });
    const second = runSyntheticStory(
      request({ runId: "second", worker: sim.worker, clock: shared }),
    );
    expect(sim.calls.map(({ request }) => request.runId)).toEqual([
      "first",
      "first",
      "second",
    ]);
    expect(getEventListeners(human.signal, "abort")).toHaveLength(1);
    expect(shared.scheduled.size).toBe(2);
    human.abort();
    expect(sim.calls.map(({ aborts }) => aborts)).toEqual([1, 1, 0]);
    sim.call(0).complete(outcome(sim.call(0).request));
    sim.call(2).complete(outcome(sim.call(2).request));
    await checkpoint();
    expect(resolved).toBe(false);
    expect(sim.calls.map(({ request }) => request.runId)).toEqual([
      "first",
      "first",
      "second",
      "second",
    ]);
    sim.call(1).complete(
      outcome(sim.call(1).request, {
        status: "cancelled",
        usage: { input: null, cachedInput: 1, output: null },
        evidence: [],
      }),
    );
    sim.call(3).complete(outcome(sim.call(3).request));
    const [cancelled, successful] = await Promise.all([first, second]);
    expect(cancelled).toMatchObject({
      status: "cancelled",
      reason: { code: "human-cancelled" },
    });
    expect(
      finished(cancelled).map(({ outcome, reason }) => [
        outcome.status,
        outcome.usage,
        reason,
      ]),
    ).toEqual([
      [
        "cancelled",
        { input: 10, cachedInput: 3, output: null },
        "human-cancelled",
      ],
      [
        "cancelled",
        { input: null, cachedInput: 1, output: null },
        "human-cancelled",
      ],
    ]);
    expect(
      finished(cancelled).every(({ outcome }) => outcome.evidence.length === 0),
    ).toBe(true);
    expect(successful).toMatchObject({
      status: "ready-for-human-review",
      runId: "second",
    });
    expect(shared.scheduled.size).toBe(0);
    expect(shared.releases).toBe(2);
    expect(getEventListeners(human.signal, "abort")).toHaveLength(0);
    expect(
      sim.calls.every(
        ({ request, settled }) =>
          settled && getEventListeners(request.signal, "abort").length === 0,
      ),
    ).toBe(true);
    const trace = structuredClone(cancelled.events);
    shared.time = 60_000;
    shared.fireDue();
    await checkpoint();
    expect(cancelled.events).toEqual(trace);
    expect(sim.calls).toHaveLength(4);
    terminal(cancelled);
    terminal(successful);
  });

  it("keeps the first observed failure while joining a sibling across caller cancellation and deadline", async () => {
    const sim = simulate();
    const human = new AbortController();
    const clock = new ManualClock();
    let resolved = false;
    const run = runSyntheticStory(
      request({
        ...forkStory(),
        worker: sim.worker,
        clock,
        signal: human.signal,
      }),
    ).then((result) => {
      resolved = true;
      return result;
    });
    expect(sim.ids()).toEqual(["engineering", "docs"]);
    sim.call(1).complete(outcome(sim.call(1).request, { status: "failed" }));
    await checkpoint();
    expect(sim.call(0).aborts).toBe(1);
    expect(sim.call(1).aborts).toBe(0);
    expect(resolved).toBe(false);
    human.abort();
    clock.time = 30_000;
    clock.fireDue();
    expect(resolved).toBe(false);
    sim
      .call(0)
      .complete(
        outcome(sim.call(0).request, { status: "cancelled", evidence: [] }),
      );
    const result = await run;
    expect(result).toMatchObject({
      status: "blocked",
      reason: { code: "worker-failed", assignmentId: "docs" },
    });
    expect(finished(result).map(({ reason }) => reason)).toEqual([
      "worker-failed",
      "sibling-stopped",
    ]);
    expect(sim.ids()).toEqual(["engineering", "docs"]);
    expect(clock.scheduled.size).toBe(0);
    expect(clock.releases).toBe(1);
    expect(getEventListeners(human.signal, "abort")).toHaveLength(0);
    terminal(result);
  });

  it.each([29_999, 30_000, 30_001])(
    "arbitrates a final completion at %s ms even without the timer callback",
    async (time) => {
      const sim = simulate();
      const clock = new ManualClock();
      const run = runSyntheticStory(request({ worker: sim.worker, clock }));
      sim.call(0).complete(outcome(sim.call(0).request));
      await checkpoint();
      expect(sim.ids()).toEqual(["engineering", "verify"]);
      clock.time = time;
      sim.call(1).complete(outcome(sim.call(1).request));
      const result = await run;
      if (time < 30_000) {
        expect(result.status).toBe("ready-for-human-review");
      } else {
        expect(result).toMatchObject({
          status: "blocked",
          reason: { code: "deadline-exceeded" },
        });
        expect(finished(result).at(-1)).toMatchObject({
          outcome: { status: "timed-out" },
          reason: "deadline-exceeded",
        });
      }
      expect(clock.scheduled.size).toBe(0);
      expect(clock.releases).toBe(1);
      terminal(result);
    },
  );

  it.each(["timer-first", "failure-first", "cancel-first"] as const)(
    "uses deadline precedence at equality (%s)",
    async (order) => {
      const sim = simulate();
      const clock = new ManualClock();
      const human = new AbortController();
      const run = runSyntheticStory(
        request({
          ...forkStory(),
          worker: sim.worker,
          signal: human.signal,
          clock,
        }),
      );
      expect(sim.ids()).toEqual(["engineering", "docs"]);
      clock.time = 30_000;
      const failure = () =>
        sim
          .call(0)
          .complete(outcome(sim.call(0).request, { status: "failed" }));
      if (order === "timer-first") {
        clock.fireDue();
        human.abort();
        failure();
      } else if (order === "cancel-first") {
        human.abort();
        failure();
        clock.fireDue();
      } else {
        failure();
        await checkpoint(); // Observe the completion before delivering other stimuli.
        human.abort();
        clock.fireDue();
      }
      expect(sim.call(1).aborts).toBe(1);
      sim.call(1).complete(outcome(sim.call(1).request));
      const result = await run;
      expect(result).toMatchObject({
        status: "blocked",
        reason: { code: "deadline-exceeded" },
      });
      expect(finished(result).map(({ outcome }) => outcome.status)).toEqual([
        "timed-out",
        "timed-out",
      ]);
      expect(sim.ids()).toEqual(["engineering", "docs"]);
      expect(clock.scheduled.size).toBe(0);
      expect(clock.releases).toBe(1);
      expect(getEventListeners(human.signal, "abort")).toHaveLength(0);
      terminal(result);
    },
  );

  it.each([0, 1])(
    "retains the first terminal worker observed before the deadline (index %s)",
    async (index) => {
      const sim = simulate();
      const run = runSyntheticStory(
        request({ ...forkStory(), worker: sim.worker }),
      );
      expect(sim.ids()).toEqual(["engineering", "docs"]);
      const values = [
        outcome(sim.call(0).request, { status: "failed" }),
        outcome(sim.call(1).request, { status: "timed-out" }),
      ];
      sim.call(index).complete(values[index]);
      sim.call(1 - index).complete(values[1 - index]);
      const result = await run;
      expect(result).toMatchObject({
        status: "blocked",
        reason: {
          code: index === 0 ? "worker-failed" : "worker-timed-out",
          assignmentId: index === 0 ? "engineering" : "docs",
        },
      });
      expect(finished(result).at(-1)).toMatchObject({
        reason: "sibling-stopped",
      });
      terminal(result);
    },
  );

  it("does not reset the deadline or admit more retries after the deadline", async () => {
    const sim = simulate();
    const clock = new ManualClock();
    const run = runSyntheticStory(request({ worker: sim.worker, clock }));
    expect(sim.ids()).toEqual(["engineering"]);
    clock.time = 29_999;
    sim.call(0).complete(transient(sim.call(0).request));
    await checkpoint();
    expect(sim.call(1).request.attempt).toBe(2);
    expect([...clock.scheduled.values()]).toEqual([30_000]);
    clock.time = 30_000;
    clock.fireDue();
    expect(sim.call(1).aborts).toBe(1);
    sim.call(1).complete(transient(sim.call(1).request));
    const result = await run;
    expect(result).toMatchObject({
      status: "blocked",
      reason: { code: "deadline-exceeded" },
    });
    expect(sim.ids()).toEqual(["engineering", "engineering"]);
    expect(clock.scheduled.size).toBe(0);
    expect(clock.releases).toBe(1);
    terminal(result);
  });
});

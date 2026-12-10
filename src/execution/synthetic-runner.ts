import { addAbortListener } from "node:events";
import { isId } from "../domain/boundary.js";
import type {
  Assignment,
  AttemptIdentity,
  ExecutionPlan,
  PlanAuthorization,
  SyntheticCorrection,
  SyntheticGateFailure,
  SyntheticGateResult,
  SyntheticPlanPolicy,
  SyntheticStoryEvent,
  SyntheticStoryStopReason,
} from "../domain/contracts.js";
import {
  inspectSyntheticPlan,
  isPlanAuthorization,
} from "../domain/validate-plan.js";
import {
  emptyOutcome,
  inspectOutcome,
  maxAttemptMetadata,
} from "./attempt-result.js";
import {
  inspectGateResult,
  isQualityPolicy,
  withinQualityBounds,
  type SyntheticGate,
  type SyntheticQualityPolicy,
} from "./quality-gate.js";

export interface SyntheticClock {
  /** Monotonic, nonnegative safe integer milliseconds. */
  now(): number;
  /** Schedule once; return a nonthrowing disposer. The callback may not run inline. */
  schedule(delayMs: number, callback: () => void): () => void;
}

/** Return a report or a Promise that settles after owned simulated work is released. */
export type SyntheticWorker = (
  attempt: AttemptIdentity & {
    readonly assignment: Assignment;
    readonly signal: AbortSignal;
    /** Only the eligible findings for this implementation assignment, if any. */
    readonly corrections?: readonly SyntheticCorrection[];
  },
) => unknown;

export interface SyntheticRunRequest {
  readonly runId: string;
  readonly plan: unknown;
  /** Effective policy supplied by the trusted caller, not embedded in the proposal. */
  readonly policy: SyntheticPlanPolicy | null;
  readonly authorization: PlanAuthorization | null;
  readonly worker: SyntheticWorker;
  /** Omit to retain the verification-only synthetic runner behavior. */
  readonly quality?: SyntheticQualityPolicy;
  readonly signal?: AbortSignal;
  readonly clock?: SyntheticClock;
}

export type SyntheticRunResult = {
  readonly events: readonly SyntheticStoryEvent[];
  readonly revision?: number;
} & (
  | { readonly status: "ready-for-human-review"; readonly runId: string }
  | {
      readonly status: "blocked" | "cancelled";
      readonly runId: string | null;
      readonly reason: SyntheticStoryStopReason;
    }
);

const maxAssignments = 64;
const maxTotalAttempts = 256;
const maxTimerMs = 2_147_483_647;
const systemClock: SyntheticClock = {
  now: () => Math.floor(performance.now()),
  schedule(delayMs, callback) {
    const timer = setTimeout(callback, delayMs);
    return () => clearTimeout(timer);
  },
};

function stoppedResult(
  runId: string | null,
  events: SyntheticStoryEvent[],
  reason: SyntheticStoryStopReason,
  revision?: number,
): SyntheticRunResult {
  const status = reason.code === "human-cancelled" ? "cancelled" : "blocked";
  events.push({
    schemaVersion: 1,
    type: "story.finished",
    runId,
    status,
    reason,
    ...(revision !== undefined && { revision }),
  });
  return {
    status,
    runId,
    reason,
    events,
    ...(revision !== undefined && { revision }),
  };
}

function withinBounds({
  assignments,
  effectiveLimits,
}: ExecutionPlan): boolean {
  return (
    assignments.length <= maxAssignments &&
    effectiveLimits.maxConcurrency <= maxAssignments &&
    effectiveLimits.maxDurationMs <= maxTimerMs &&
    effectiveLimits.maxAttemptsPerAssignment <=
      Math.floor(maxTotalAttempts / assignments.length) &&
    assignments.every(
      ({ responsibilities }) =>
        responsibilities.reduce(
          (sum, claim) => sum + claim.evidenceIds.length,
          0,
        ) <=
        maxAttemptMetadata / 2,
    )
  );
}

interface AssignmentState {
  readonly assignment: Assignment;
  readonly index: number;
  readonly implementationCriteria: ReadonlySet<string>;
  readonly verificationCriteria: ReadonlySet<string>;
  attempts: number;
  cycleAttempts: number;
  status: "pending" | "active" | "succeeded" | "stopped";
}

/** Run only cooperative, in-memory simulations of an authorized synthetic plan. */
export async function runSyntheticStory({
  runId,
  plan,
  policy,
  authorization,
  worker,
  quality,
  signal,
  clock = systemClock,
}: SyntheticRunRequest): Promise<SyntheticRunResult> {
  const events: SyntheticStoryEvent[] = [];
  if (!isId(runId))
    return stoppedResult(null, events, { code: "invalid-run-id" });
  if (!policy) return stoppedResult(runId, events, { code: "missing-policy" });
  if (authorization !== null && !isPlanAuthorization(authorization))
    return stoppedResult(runId, events, { code: "invalid-authorization" });

  const checked = inspectSyntheticPlan(plan, policy, authorization);
  if (!checked.valid)
    return stoppedResult(runId, events, {
      code: "invalid-plan",
      validation: checked,
    });
  if (!withinBounds(checked.plan))
    return stoppedResult(runId, events, { code: "unsupported-limits" });
  let gatePolicy:
    | { ids: readonly string[]; run: SyntheticGate; maxRevisions: number }
    | undefined;
  if (quality !== undefined) {
    try {
      if (!isQualityPolicy(quality))
        return stoppedResult(runId, events, { code: "invalid-quality-policy" });
      if (!withinQualityBounds(quality))
        return stoppedResult(runId, events, {
          code: "unsupported-quality-limits",
        });
      gatePolicy = {
        ids: quality.gates.map(({ id }) => id),
        run: quality.runGate,
        maxRevisions: quality.requestedMaxRevisions,
      };
    } catch {
      return stoppedResult(runId, events, { code: "invalid-quality-policy" });
    }
  }
  // Only the checked execution inputs survive admission. Neither policy nor grants
  // are consulted later, and the worker receives its own copy of each assignment.
  const { assignments, effectiveLimits } = structuredClone(checked.plan);
  const started = clock.now();
  const deadline = started + effectiveLimits.maxDurationMs;
  if (
    !Number.isSafeInteger(started) ||
    started < 0 ||
    !Number.isSafeInteger(deadline)
  ) {
    return stoppedResult(runId, events, { code: "unsupported-clock" });
  }
  let revision = 0;
  const revisionIdentity = () => (gatePolicy ? { revision } : {});
  events.push({
    schemaVersion: 1,
    type: "story.started",
    runId,
    ...revisionIdentity(),
  });
  if (signal?.aborted)
    return stoppedResult(
      runId,
      events,
      { code: "human-cancelled" },
      revisionIdentity().revision,
    );

  const kinds = new Map(
    gatePolicy ? policy.responsibilities.map(({ id, kind }) => [id, kind]) : [],
  );
  const states = new Map<string, AssignmentState>(
    assignments.map((assignment, index) => {
      const implementationCriteria = new Set<string>();
      const verificationCriteria = new Set<string>();
      for (const { id, criterionIds } of assignment.responsibilities) {
        const kind = kinds.get(id);
        if (kind === "implementation") {
          for (const criterionId of criterionIds)
            implementationCriteria.add(criterionId);
        } else if (kind === "independent-verification") {
          for (const criterionId of criterionIds)
            verificationCriteria.add(criterionId);
        }
      }
      return [
        assignment.id,
        {
          assignment,
          index,
          implementationCriteria,
          verificationCriteria,
          attempts: 0,
          cycleAttempts: 0,
          status: "pending",
        },
      ];
    }),
  );
  const implementationCriteria = new Set(
    [...states.values()].flatMap((state) => [...state.implementationCriteria]),
  );
  const active = new Set<AbortController>();
  let requestedCorrections: SyntheticCorrection[] = [];
  let cycleCorrections: readonly SyntheticCorrection[] = [];
  let stop: SyntheticStoryStopReason | undefined;
  let wake: (() => void) | undefined;

  function latch(reason: SyntheticStoryStopReason): void {
    if (stop) return;
    stop = reason;
    for (const call of active) call.abort();
  }

  function observeStop(): SyntheticStoryStopReason | undefined {
    if (!stop) {
      if (clock.now() >= deadline) latch({ code: "deadline-exceeded" });
      else if (signal?.aborted) latch({ code: "human-cancelled" });
    }
    return stop;
  }

  async function execute(state: AssignmentState): Promise<void> {
    const controller = new AbortController();
    active.add(controller);
    state.status = "active";
    const identity = {
      runId,
      assignmentId: state.assignment.id,
      attempt: ++state.attempts,
      ...(gatePolicy && {
        revision,
        sessionId: `revision-${revision}-session-${state.index + 1}`,
      }),
    };
    if (++state.cycleAttempts > 1)
      events.push({ schemaVersion: 1, type: "attempt.retrying", ...identity });
    events.push({ schemaVersion: 1, type: "attempt.started", ...identity });

    let checkedOutcome;
    try {
      const corrections = cycleCorrections.filter(({ criterionId }) =>
        state.implementationCriteria.has(criterionId),
      );
      const response = await worker({
        ...identity,
        assignment: structuredClone(state.assignment),
        signal: controller.signal,
        ...(corrections.length > 0 && {
          corrections: structuredClone(corrections),
        }),
      });
      checkedOutcome = inspectOutcome(
        response,
        identity,
        state.assignment,
        state.verificationCriteria,
      );
    } catch {
      checkedOutcome = {
        outcome: emptyOutcome(identity, "failed"),
        reason: "worker-exception",
        correctionCriterion: undefined,
      } as const;
    }
    active.delete(controller);

    const stopped = observeStop();
    if (stopped) {
      const reason =
        stopped.code === "deadline-exceeded" ||
        stopped.code === "human-cancelled"
          ? stopped.code
          : "sibling-stopped";
      const status = reason === "deadline-exceeded" ? "timed-out" : "cancelled";
      events.push({
        schemaVersion: 1,
        type: "attempt.finished",
        reason,
        outcome: emptyOutcome(identity, status, checkedOutcome.outcome.usage),
      });
      state.status = "stopped";
    } else {
      const { outcome, reason, correctionCriterion } = checkedOutcome;
      const failure =
        correctionCriterion !== undefined &&
        !implementationCriteria.has(correctionCriterion)
          ? "invalid-correction"
          : reason === "transient-failure" &&
              identity.attempt === effectiveLimits.maxAttemptsPerAssignment
            ? "attempt-limit-reached"
            : reason;
      events.push({
        schemaVersion: 1,
        type: "attempt.finished",
        outcome,
        ...(failure
          ? { reason: failure }
          : correctionCriterion !== undefined && {
              reason: "correction-requested" as const,
            }),
      });
      if (failure === "transient-failure") {
        state.status = "pending";
      } else if (failure) {
        state.status = "stopped";
        latch({ code: failure, ...identity });
      } else if (correctionCriterion !== undefined) {
        state.status = "stopped";
        requestedCorrections.push({
          code: "acceptance-mismatch",
          source: identity,
          criterionId: correctionCriterion,
        });
      } else {
        state.status = "succeeded";
      }
    }
    wake?.();
    wake = undefined;
  }

  async function executeGate(
    gateId: string,
    runGate: SyntheticGate,
  ): Promise<void> {
    const identity = { runId, gateId, revision };
    const controller = new AbortController();
    active.add(controller);
    events.push({ schemaVersion: 1, type: "gate.started", ...identity });
    let result: SyntheticGateResult | undefined;
    let failure: SyntheticGateFailure | undefined;
    try {
      const checkedGate = inspectGateResult(
        await runGate({ ...identity, signal: controller.signal }),
        identity,
      );
      if ("result" in checkedGate) result = checkedGate.result;
      else failure = checkedGate.reason;
    } catch {
      failure = "gate-exception";
    } finally {
      active.delete(controller);
    }

    const stopped = observeStop();
    if (
      stopped?.code === "human-cancelled" ||
      stopped?.code === "deadline-exceeded"
    ) {
      events.push({
        schemaVersion: 1,
        type: "gate.finished",
        ...identity,
        reason: stopped.code,
      });
      return;
    }
    if (result?.status === "failed") {
      const criterionId = result.correction?.criterionId;
      if (criterionId === undefined) {
        failure = "gate-failed";
      } else if (
        result.code !== "quality-mismatch" ||
        !implementationCriteria.has(criterionId)
      ) {
        failure = "invalid-correction";
      } else {
        requestedCorrections.push({
          code: "quality-mismatch",
          source: identity,
          criterionId,
        });
      }
    }
    const reason =
      failure ??
      (requestedCorrections.length > 0 ? "correction-requested" : undefined);
    events.push({
      schemaVersion: 1,
      type: "gate.finished",
      ...identity,
      ...(result && { result }),
      ...(reason && { reason }),
    });
    if (failure) latch({ code: failure, ...identity });
  }

  let disposeAlarm: (() => void) | undefined;
  function armDeadline(): void {
    if (observeStop()) return;
    const delay = Math.max(1, deadline - clock.now());
    disposeAlarm = clock.schedule(delay, () => {
      // Dispose the current registration even if an injected clock wakes early.
      disposeAlarm?.();
      disposeAlarm = undefined;
      armDeadline();
    });
  }

  const abortListener = signal && addAbortListener(signal, observeStop);
  try {
    armDeadline();
    for (;;) {
      for (;;) {
        while (
          !observeStop() &&
          requestedCorrections.length === 0 &&
          active.size < effectiveLimits.maxConcurrency
        ) {
          const next = [...states.values()].find(
            ({ assignment, status }) =>
              status === "pending" &&
              assignment.dependsOn.every(
                (id) => states.get(id)?.status === "succeeded",
              ),
          );
          if (!next) break;
          // execute owns this call through settlement, even after admission closes.
          void execute(next);
        }
        // A validated DAG is complete when no work is eligible or admission is
        // closed, and every admitted call has finished.
        if (active.size === 0) break;
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
      }
      if (!gatePolicy) break;
      for (const gateId of gatePolicy.ids) {
        if (observeStop() || requestedCorrections.length > 0) break;
        await executeGate(gateId, gatePolicy.run);
      }
      if (observeStop() || requestedCorrections.length === 0) break;
      if (revision === gatePolicy.maxRevisions) {
        latch({ code: "revision-limit-reached" });
        break;
      }
      const exhausted = [...states.values()].find(
        ({ attempts }) => attempts >= effectiveLimits.maxAttemptsPerAssignment,
      );
      if (exhausted) {
        latch({
          code: "revision-attempt-budget-exhausted",
          assignmentId: exhausted.assignment.id,
        });
        break;
      }
      cycleCorrections = requestedCorrections;
      requestedCorrections = [];
      revision++;
      for (const state of states.values()) {
        state.status = "pending";
        state.cycleAttempts = 0;
      }
      events.push({
        schemaVersion: 1,
        type: "revision.started",
        runId,
        revision,
        corrections: cycleCorrections,
      });
    }
  } finally {
    abortListener?.[Symbol.dispose]();
    disposeAlarm?.();
  }
  if (stop)
    return stoppedResult(runId, events, stop, revisionIdentity().revision);
  const status = "ready-for-human-review";
  events.push({
    schemaVersion: 1,
    type: "story.finished",
    runId,
    status,
    ...revisionIdentity(),
  });
  return { status, runId, events, ...revisionIdentity() };
}

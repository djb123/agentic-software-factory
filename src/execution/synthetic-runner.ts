import { addAbortListener } from "node:events";
import { isId } from "../domain/boundary.js";
import type {
  Assignment,
  AttemptIdentity,
  ExecutionPlan,
  PlanAuthorization,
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
  },
) => unknown;

export interface SyntheticRunRequest {
  readonly runId: string;
  readonly plan: unknown;
  /** Effective policy supplied by the trusted caller, not embedded in the proposal. */
  readonly policy: SyntheticPlanPolicy | null;
  readonly authorization: PlanAuthorization | null;
  readonly worker: SyntheticWorker;
  readonly signal?: AbortSignal;
  readonly clock?: SyntheticClock;
}

export type SyntheticRunResult = {
  readonly events: readonly SyntheticStoryEvent[];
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
): SyntheticRunResult {
  const status = reason.code === "human-cancelled" ? "cancelled" : "blocked";
  events.push({
    schemaVersion: 1,
    type: "story.finished",
    runId,
    status,
    reason,
  });
  return { status, runId, reason, events };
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
  attempts: number;
  status: "pending" | "active" | "succeeded" | "stopped";
}

/** Run only cooperative, in-memory simulations of an authorized synthetic plan. */
export async function runSyntheticStory({
  runId,
  plan,
  policy,
  authorization,
  worker,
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
  events.push({ schemaVersion: 1, type: "story.started", runId });
  if (signal?.aborted)
    return stoppedResult(runId, events, { code: "human-cancelled" });

  const states = new Map<string, AssignmentState>(
    assignments.map((assignment) => [
      assignment.id,
      { assignment, attempts: 0, status: "pending" },
    ]),
  );
  const active = new Set<AbortController>();
  let stop: SyntheticStoryStopReason | undefined;
  let wake: (() => void) | undefined;

  function latch(reason: SyntheticStoryStopReason): void {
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
    };
    if (identity.attempt > 1)
      events.push({ schemaVersion: 1, type: "attempt.retrying", ...identity });
    events.push({ schemaVersion: 1, type: "attempt.started", ...identity });

    let checkedOutcome;
    try {
      const response = await worker({
        ...identity,
        assignment: structuredClone(state.assignment),
        signal: controller.signal,
      });
      checkedOutcome = inspectOutcome(response, identity, state.assignment);
    } catch {
      checkedOutcome = {
        outcome: emptyOutcome(identity, "failed"),
        reason: "worker-exception",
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
      const { outcome, reason } = checkedOutcome;
      const failure =
        reason === "transient-failure" &&
        identity.attempt === effectiveLimits.maxAttemptsPerAssignment
          ? "attempt-limit-reached"
          : reason;
      events.push({
        schemaVersion: 1,
        type: "attempt.finished",
        outcome,
        ...(failure && { reason: failure }),
      });
      if (failure === "transient-failure") {
        state.status = "pending";
      } else if (failure) {
        state.status = "stopped";
        latch({ code: failure, ...identity });
      } else {
        state.status = "succeeded";
      }
    }
    wake?.();
    wake = undefined;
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
      while (!observeStop() && active.size < effectiveLimits.maxConcurrency) {
        const next = [...states.values()].find(
          ({ assignment, status }) =>
            status === "pending" &&
            assignment.dependsOn.every(
              (id) => states.get(id)?.status === "succeeded",
            ),
        );
        if (!next) break;
        // execute owns this call through settlement, including on a stopped run.
        void execute(next);
      }
      // With a validated DAG, no active or eligible work means all work
      // succeeded or admission was stopped. No separate race promise is needed.
      if (active.size === 0) break;
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
    }
  } finally {
    abortListener?.[Symbol.dispose]();
    disposeAlarm?.();
  }
  if (stop) return stoppedResult(runId, events, stop);
  const status = "ready-for-human-review";
  events.push({ schemaVersion: 1, type: "story.finished", runId, status });
  return { status, runId, events };
}

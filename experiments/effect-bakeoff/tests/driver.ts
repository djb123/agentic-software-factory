import { setImmediate } from "node:timers/promises";
import type { FixtureRig, ReviewBarriers } from "../shared/fixtures.js";
import type { Scenario } from "./scenarios.js";

export interface DriverContext {
  rig: FixtureRig;
  barriers: ReviewBarriers;
  scenario: Scenario;
  signal: AbortSignal;
  cancel(): void;
  isFinished(): boolean;
}

// Observe fixture boundaries, not candidate internals or a framework scheduler.
// Call settlement/abort can change in place without appending an observation.
function checkpoint({ rig, barriers, signal }: DriverContext): string {
  return JSON.stringify({
    observations: rig.observations.length,
    events: rig.events.length,
    validations: rig.trace.validations.length,
    calls: rig.trace.calls.map((c) => [
      c.status,
      c.settledOrder,
      c.abortedOrder,
    ]),
    reviewsWaiting: barriers.pending,
    cancelled: signal.aborted,
    timers: [rig.clock.pending, rig.clock.next],
  });
}

/** Test coordination only; never supplies workflow policy or terminal results. */
export async function drive(context: DriverContext): Promise<void> {
  const { rig, barriers, scenario, signal, cancel, isFinished } = context;
  for (let turn = 0; turn < 200 && !isFinished(); turn++) {
    const before = checkpoint(context);
    // Drain Promise work at the current time, then recheck every coordination
    // condition. Any observed progress buys another checkpoint, not a time jump.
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
    if (isFinished()) break;
    if (checkpoint(context) !== before) continue;

    // A stable checkpoint has no newly observed immediate coordination work.
    // Advance only now; all checkpoints share the same finite outer budget.
    const cancelAt =
      !signal.aborted && scenario.cancelAtMs !== undefined
        ? scenario.cancelAtMs
        : Infinity;
    const next = Math.min(rig.clock.next ?? Infinity, cancelAt);
    if (next === Infinity)
      throw new Error(
        "Stalled coordination: no virtual timer or eligible cancellation; inspect fixture calls and review arrivals",
      );
    rig.clock.advanceTo(next);
    // Preserve same-checkpoint precedence: abort synchronously after resolving
    // due timers and before any of their Promise continuations can execute.
    if (
      scenario.cancelAtMs !== undefined &&
      rig.clock.now() >= scenario.cancelAtMs
    )
      cancel();
  }
  if (!isFinished())
    throw new Error(
      "Candidate did not settle within the bounded deterministic driver",
    );
}

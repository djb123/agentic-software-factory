import { getEventListeners } from "node:events";
import { setImmediate } from "node:timers/promises";
import { expect } from "vitest";
import type { WorkflowResult } from "../shared/contracts.js";
import {
  createFixtureRig,
  ReviewBarriers,
  syntheticIssue,
} from "../shared/fixtures.js";
import type { FixturePlan, FixtureRig } from "../shared/fixtures.js";
import { drive } from "../tests/driver.js";
import { scenarios } from "../tests/scenarios.js";
import { runWorkflow } from "./workflow.js";

/** Private tests use the same fixed-point driver; setup is outside the run. */
export async function privateCase(
  plan: FixturePlan = {},
  configure?: (rig: FixtureRig, human: AbortController) => void,
) {
  const barriers = new ReviewBarriers();
  const rig = createFixtureRig({ ...plan, reviewBarriers: barriers });
  const human = new AbortController();
  configure?.(rig, human);
  let finished = false;
  const pending = runWorkflow(syntheticIssue, {
    runId: "private-run",
    signal: human.signal,
    dependencies: rig.dependencies,
  }).finally(() => {
    finished = true;
  });
  try {
    await drive({
      rig,
      barriers,
      scenario: scenarios[0]!,
      signal: human.signal,
      cancel: () => human.abort(),
      isFinished: () => finished,
    });
    const result = await pending;
    return { rig, human, result };
  } finally {
    if (!finished) {
      human.abort();
      barriers.openAll();
      await pending;
    }
  }
}

export async function assertQuiescent(
  rig: FixtureRig,
  human: AbortController,
  result: WorkflowResult,
): Promise<void> {
  expect(rig.clock.pending).toBe(0);
  expect(rig.active).toBe(0);
  expect(getEventListeners(human.signal, "abort")).toHaveLength(0);
  for (const call of rig.trace.calls) {
    expect(call.status).not.toBe("pending");
    expect(getEventListeners(call.signal, "abort")).toHaveLength(0);
  }
  expect(rig.events.at(-1)).toMatchObject({
    type: "workflow.terminal",
    outcome: result.outcome,
  });
  const before = [rig.events.length, rig.trace.calls.length];
  rig.clock.advanceTo(rig.clock.now() + 10_000);
  await setImmediate();
  expect([rig.events.length, rig.trace.calls.length]).toEqual(before);
}

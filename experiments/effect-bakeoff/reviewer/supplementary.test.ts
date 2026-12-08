import { getEventListeners } from "node:events";
import { setImmediate } from "node:timers/promises";
import { describe, expect, test } from "vitest";
import type {
  AgentExecution,
  AgentRole,
  RunWorkflow,
} from "../shared/contracts.js";
import {
  createFixtureRig,
  knownUsage,
  ReviewBarriers,
  syntheticFailure,
  syntheticIssue,
  syntheticResponse,
} from "../shared/fixtures.js";
import type { FixturePlan, FixtureRig } from "../shared/fixtures.js";
import { drive } from "../tests/driver.js";
import { scenarios } from "../tests/scenarios.js";
import { runWorkflow as conventional } from "../conventional/workflow.js";
import { runWorkflow as effect } from "../effect/workflow.js";

// Reviewer-owned checks: no candidate helper, private oracle or scheduler hook.
async function run(
  candidate: RunWorkflow,
  plan: FixturePlan = {},
  configure?: (rig: FixtureRig, human: AbortController) => void,
  runId = "reviewer-run",
) {
  const barriers = new ReviewBarriers();
  const rig = createFixtureRig({ ...plan, reviewBarriers: barriers });
  const human = new AbortController();
  configure?.(rig, human);
  let finished = false;
  const pending = candidate(syntheticIssue, {
    runId,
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
    const finishedAt = rig.clock.now();
    expect(rig.active).toBe(0);
    expect(rig.owned.size).toBe(0);
    expect(rig.clock.pending).toBe(0);
    expect(getEventListeners(human.signal, "abort")).toHaveLength(0);
    for (const call of rig.trace.calls) {
      expect(call.status).not.toBe("pending");
      expect(getEventListeners(call.signal, "abort")).toHaveLength(0);
    }
    expect(rig.events.map((e) => e.sequence)).toEqual(
      rig.events.map((_, i) => i),
    );
    expect(rig.events.every((e) => e.runId === runId)).toBe(true);
    expect(rig.events.at(-1)).toMatchObject({
      type: "workflow.terminal",
      outcome: result.outcome,
    });
    const snapshot = [rig.events.length, rig.trace.calls.length];
    rig.clock.advanceTo(finishedAt + 10_000);
    await setImmediate();
    expect([rig.events.length, rig.trace.calls.length]).toEqual(snapshot);
    return { result, rig, human, finishedAt };
  } finally {
    if (!finished) {
      human.abort();
      barriers.openAll();
      await pending;
    }
  }
}

for (const [name, candidate] of [
  ["A", conventional],
  ["B", effect],
] as const) {
  describe(`Independent candidate ${name}`, () => {
    test.each(["code-review", "qa"] as const)(
      "%s deadline precedes simultaneous sibling failure",
      async (deadlineRole) => {
        const sibling = deadlineRole === "qa" ? "code-review" : "qa";
        const { result, rig, finishedAt } = await run(candidate, {
          agents: {
            [deadlineRole]: [
              {
                kind: "value",
                value: syntheticResponse(deadlineRole),
                delayMs: 101,
              },
            ],
            [sibling]: [
              {
                kind: "failure",
                failure: syntheticFailure(sibling, "transient"),
              },
              {
                kind: "failure",
                failure: syntheticFailure(sibling),
                delayMs: 90,
              },
            ],
          },
        });
        // Retry starts at 10; its failure and the sibling's original deadline
        // become observable together at 100. Operation timeout has priority.
        expect(result.outcome).toMatchObject({
          status: "timeout",
          stage: deadlineRole,
        });
        expect(finishedAt).toBe(100);
        expect(rig.trace.calls.some((c) => c.stage === "quality-gate")).toBe(
          false,
        );
      },
    );

    test.each([false, true])(
      "successful review and terminal sibling at one checkpoint, failure first=%s",
      async (failureFirst) => {
        const settlements: { role: AgentRole; finish(): void }[] = [];
        const { result, rig } = await run(candidate, {}, (rig) => {
          const original = rig.dependencies.agents.execute;
          rig.dependencies.agents.execute = (request, signal) => {
            if (request.role !== "code-review" && request.role !== "qa")
              return original(request, signal);
            return rig.trace.service(
              request.role,
              request.revision,
              request.attempt,
              signal,
              () =>
                new Promise<AgentExecution>((resolve) => {
                  settlements.push({
                    role: request.role,
                    finish: () =>
                      resolve(
                        request.role === "qa"
                          ? {
                              status: "failed",
                              failure: syntheticFailure("qa"),
                              usage: knownUsage,
                            }
                          : {
                              status: "response",
                              response: syntheticResponse("code-review"),
                              usage: knownUsage,
                            },
                      ),
                  });
                  if (settlements.length === 2) {
                    const ordered = failureFirst
                      ? settlements.toReversed()
                      : settlements;
                    for (const item of ordered) item.finish();
                  }
                }),
              request,
            );
          };
        });
        expect(result.outcome).toMatchObject({
          status: "failed",
          failure: { stage: "qa", code: "permanent" },
        });
        expect(rig.trace.calls.some((c) => c.stage === "quality-gate")).toBe(
          false,
        );
        expect(
          rig.events.some(
            (e) =>
              e.type === "delivery.ready" || e.type === "reviews.completed",
          ),
        ).toBe(false);
      },
    );

    test.each(["specification", "builder", "code-review", "qa"] as const)(
      "unsolicited %s cancellation cannot claim human cancellation",
      async (role) => {
        const { result, human, rig } = await run(candidate, {}, (rig) => {
          const original = rig.dependencies.agents.execute;
          rig.dependencies.agents.execute = (request, signal) =>
            request.role !== role
              ? original(request, signal)
              : rig.trace.service(
                  role,
                  request.revision,
                  request.attempt,
                  signal,
                  async () => ({
                    status: "cancelled" as const,
                    usage: knownUsage,
                  }),
                  request,
                );
        });
        expect(human.signal.aborted).toBe(false);
        expect(rig.events.some((e) => e.type === "delivery.ready")).toBe(false);
        // No human or originating parent stop exists. This is an unexpected
        // injected service outcome, never evidence of a human decision.
        expect(result.outcome).toMatchObject({
          status: "failed",
          failure: {
            code: "unexpected_exception",
            stage: role,
            retryable: false,
            message: expect.any(String),
          },
        });
      },
    );

    test("thrown input validation becomes actionable sanitized unexpected failure before acquisition", async () => {
      const { result, rig } = await run(candidate, {}, (rig) => {
        rig.dependencies.validation.issue = () => {
          throw new Error("PRIVATE_VALIDATION_SENTINEL");
        };
      });
      expect(result.outcome).toMatchObject({
        status: "failed",
        failure: {
          code: "unexpected_exception",
          retryable: false,
          message: expect.stringMatching(/inspect/i),
        },
      });
      expect(JSON.stringify(result)).not.toContain(
        "PRIVATE_VALIDATION_SENTINEL",
      );
      expect(rig.trace.calls).toHaveLength(0);
    });

    test("concurrent workflows retain independent identities, usage and lifecycle", async () => {
      const runs = await Promise.all([
        run(candidate, {}, undefined, "parallel-success"),
        run(
          candidate,
          {
            agents: {
              specification: [
                {
                  kind: "failure",
                  failure: syntheticFailure("specification", "transient"),
                },
              ],
            },
          },
          undefined,
          "parallel-retry",
        ),
        run(candidate, {}, (_, human) => human.abort(), "parallel-cancel"),
      ]);
      expect(runs.map((r) => r.result.outcome.status)).toEqual([
        "ready",
        "ready",
        "cancelled",
      ]);
      expect(runs.map((r) => r.result.usage.attempts)).toEqual([4, 5, 0]);
      expect(runs.map((r) => r.finishedAt)).toEqual([0, 10, 0]);
    });
  });
}

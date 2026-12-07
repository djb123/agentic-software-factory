import { getEventListeners } from "node:events";
import { setImmediate } from "node:timers/promises";
import { describe, expect, test } from "vitest";
import type {
  AgentExecution,
  AgentRole,
  WorkflowResult,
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
import { exercise } from "../tests/harness.js";
import { scenarios } from "../tests/scenarios.js";
import type { Scenario } from "../tests/scenarios.js";
import { runWorkflow } from "./workflow.js";

const success: Scenario = {
  id: 1,
  name: "private success",
  plan: {},
  status: "ready",
  counts: [1, 1, 1, 1],
  revisions: 0,
};

/** Real candidate and corrected common driver; custom adapters are inspected independently. */
async function inspectRun(
  plan: FixturePlan = {},
  options: Partial<Scenario> = {},
  configure?: (rig: FixtureRig, human: AbortController) => void,
) {
  const barriers = new ReviewBarriers();
  const rig = createFixtureRig({ ...plan, reviewBarriers: barriers });
  const human = new AbortController();
  configure?.(rig, human);
  let finished = false;
  let result: WorkflowResult | undefined;
  const pending = runWorkflow(syntheticIssue, {
    runId: "synthetic-run",
    signal: human.signal,
    dependencies: rig.dependencies,
  }).then((value) => {
    result = value;
    finished = true;
  });
  const cancel = () => {
    rig.trace.cancelByHuman();
    human.abort();
  };
  try {
    await drive({
      rig,
      barriers,
      scenario: { ...success, ...options, plan },
      signal: human.signal,
      cancel,
      isFinished: () => finished,
    });
    await pending;
    expect(result).toBeDefined();
    expect(getEventListeners(human.signal, "abort")).toHaveLength(0);
    expect(rig.clock.pending).toBe(0);
    expect(rig.trace.calls.every((call) => call.status !== "pending")).toBe(
      true,
    );
    for (const call of rig.trace.calls)
      expect(getEventListeners(call.signal, "abort")).toHaveLength(0);
    const snapshot = [rig.events.length, rig.trace.calls.length];
    const finishedAt = rig.clock.now();
    rig.clock.advanceTo(finishedAt + 10_000);
    await setImmediate();
    expect([rig.events.length, rig.trace.calls.length]).toEqual(snapshot);
    return { result: result!, rig, finishedAt };
  } finally {
    human.abort();
    barriers.openAll();
  }
}

const response = (role: AgentRole, delayMs: number) => ({
  kind: "value" as const,
  value: syntheticResponse(role),
  delayMs,
});
const failure = (role: AgentRole, delayMs = 0, transient = false) => ({
  kind: "failure" as const,
  failure: syntheticFailure(role, transient ? "transient" : "permanent"),
  delayMs,
});

describe("Effect coordination checkpoints", () => {
  test("pre-cancelled invalid input retains human precedence without acquisition", async () => {
    await exercise(runWorkflow, {
      ...success,
      input: null,
      preCancelled: true,
      status: "cancelled",
      acquired: false,
      counts: [0, 0, 0, 0],
    });
  });
  test.each([1, 100])(
    "human checkpoint beats a specification response at %i ms",
    async (delayMs) => {
      await exercise(runWorkflow, {
        ...success,
        plan: {
          agents: { specification: [response("specification", delayMs)] },
        },
        status: "cancelled",
        cancelAtMs: delayMs,
        counts: [1, 0, 0, 0],
      });
    },
  );
  test("human cancellation at the acquisition deadline releases any transferred ownership", async () => {
    await exercise(runWorkflow, {
      ...success,
      plan: {
        acquire: [
          { kind: "value", value: { id: "synthetic-lease" }, delayMs: 50 },
        ],
      },
      status: "cancelled",
      cancelAtMs: 50,
      acquired: "if_transferred",
      counts: [0, 0, 0, 0],
    });
  });
  test("human checkpoint beats an overall deadline in a revision", async () => {
    const original = scenarios.find(
      (scenario) => scenario.name === "overall deadline bounds revision work",
    )!;
    const { timeoutStage: _timeoutStage, ...scenario } = original;
    void _timeoutStage;
    await exercise(runWorkflow, {
      ...scenario,
      status: "cancelled",
      cancelAtMs: 1_000,
    });
  });
  test("cancellation after ready is latched leaves cleanup independent", async () => {
    await exercise(runWorkflow, {
      ...success,
      plan: { release: [{ kind: "value", value: undefined, delayMs: 20 }] },
      cancelAfterStop: true,
    });
  });
  test("a failed response at an exact attempt deadline is a timeout", async () => {
    const { result } = await inspectRun({
      agents: { specification: [failure("specification", 100)] },
    });
    expect(result.outcome).toMatchObject({
      status: "timeout",
      stage: "specification",
    });
  });
  test("simultaneous reviewer execution failures select code review", async () => {
    const { result } = await inspectRun({
      agents: {
        "code-review": [failure("code-review", 5)],
        qa: [failure("qa", 5)],
      },
    });
    expect(result.outcome).toMatchObject({
      status: "failed",
      failure: { stage: "code-review" },
    });
  });
  test("same-checkpoint reviewer failures use role priority despite reverse Promise settlement", async () => {
    const { result, rig } = await inspectRun({}, {}, (rig) => {
      const original = rig.dependencies.agents;
      const pending: {
        role: AgentRole;
        resolve(value: AgentExecution): void;
      }[] = [];
      rig.dependencies.agents = {
        execute(request, signal) {
          if (request.role !== "code-review" && request.role !== "qa")
            return original.execute(request, signal);
          return rig.trace.service(
            request.role,
            request.revision,
            request.attempt,
            signal,
            () =>
              new Promise<AgentExecution>((resolve) => {
                pending.push({ role: request.role, resolve });
                if (pending.length === 2)
                  queueMicrotask(() => {
                    for (const item of pending.toReversed())
                      item.resolve({
                        status: "failed",
                        failure: syntheticFailure(item.role),
                        usage: knownUsage,
                      });
                  });
              }),
            request,
          );
        },
      };
    });
    expect(
      rig.trace.calls
        .filter((call) => call.stage === "code-review" || call.stage === "qa")
        .every((call) => call.status === "failed"),
    ).toBe(true);
    expect(result.outcome).toMatchObject({
      status: "failed",
      failure: { stage: "code-review" },
    });
  });
  test("QA failure cancels code-review backoff without another attempt", async () => {
    const { result, rig } = await inspectRun({
      agents: {
        "code-review": [
          failure("code-review", 0, true),
          failure("code-review", 0, true),
        ],
        qa: [failure("qa", 15)],
      },
    });
    expect(result.outcome).toMatchObject({
      status: "failed",
      failure: { stage: "qa" },
    });
    expect(rig.count("code-review")).toBe(2);
    expect(
      rig.events.filter(
        (e) => e.type === "retry.scheduled" && e.stage === "code-review",
      ),
    ).toHaveLength(2);
    expect(rig.trace.calls.some((call) => call.stage === "quality-gate")).toBe(
      false,
    );
  });
  test("a review deadline beats a sibling execution failure at that checkpoint", async () => {
    const { result } = await inspectRun({
      agents: {
        "code-review": [
          failure("code-review", 0, true),
          failure("code-review", 90),
        ],
        qa: [response("qa", 101)],
      },
    });
    expect(result.outcome).toMatchObject({ status: "timeout", stage: "qa" });
  });
  test("agent attempts and identities reset through all revisions", async () => {
    const plan: FixturePlan = {
      agents: { builder: [], "code-review": [], qa: [] },
      gates: [false, false, true].map((passed) => ({
        kind: "value",
        value: { checks: [{ name: "gate", passed }] },
      })),
    };
    for (const role of ["builder", "code-review", "qa"] as const)
      plan.agents![role] = Array.from({ length: 3 }, () => [
        failure(role, 0, true),
        response(role, 0),
      ]).flat();
    await exercise(runWorkflow, {
      ...success,
      plan,
      counts: [1, 6, 6, 6],
      revisions: 2,
    });
  });
});

describe("Effect Promise and scope boundaries", () => {
  test("late ownership after human abort is registered and released once", async () => {
    const { result, rig } = await inspectRun(
      {},
      { cancelService: "acquire" },
      (rig) => {
        rig.dependencies.resources.acquire = (signal) =>
          rig.trace.service(
            "acquire",
            0,
            1,
            signal,
            () =>
              new Promise((resolve) => {
                signal.addEventListener(
                  "abort",
                  () => {
                    const lease = { id: "late-transfer" };
                    rig.owned.add(lease.id);
                    resolve({ ok: true, value: lease });
                  },
                  { once: true },
                );
              }),
          );
      },
    );
    expect(result.outcome).toEqual({ status: "cancelled", reason: "human" });
    expect(
      rig.events.findIndex((event) => event.type === "resource.acquired"),
    ).toBeGreaterThan(
      rig.events.findIndex((event) => event.type === "workflow.stopping"),
    );
    expect(
      rig.trace.calls.filter((call) => call.stage === "cleanup"),
    ).toHaveLength(1);
    expect(rig.owned.size).toBe(0);
  });
  test("interruption joins a cooperative external Promise and retains returned usage", async () => {
    const { result, rig } = await inspectRun(
      {},
      { cancelService: "specification" },
      (rig) => {
        const original = rig.dependencies.agents;
        rig.dependencies.agents = {
          execute: (request, signal) =>
            request.role !== "specification"
              ? original.execute(request, signal)
              : rig.trace.service(
                  "specification",
                  0,
                  1,
                  signal,
                  () =>
                    new Promise<AgentExecution>((resolve) => {
                      signal.addEventListener(
                        "abort",
                        () =>
                          queueMicrotask(() =>
                            resolve({ status: "cancelled", usage: knownUsage }),
                          ),
                        { once: true },
                      );
                    }),
                  request,
                ),
        };
      },
    );
    expect(result.outcome.status).toBe("cancelled");
    expect(result.usage).toMatchObject({ attempts: 1, total: knownUsage });
    const specification = rig.trace.calls.find(
      (call) => call.stage === "specification",
    )!;
    const cleanup = rig.trace.calls.find((call) => call.stage === "cleanup")!;
    expect(specification.settledOrder).toBeLessThan(cleanup.startedOrder);
    expect(cleanup.signal).not.toBe(specification.signal);
    expect(cleanup.initiallyAborted).toBe(false);
  });
  test.each([49, 50, 51])(
    "cleanup observes its own %i ms boundary",
    async (delayMs) => {
      const { result, finishedAt } = await inspectRun({
        release: [{ kind: "value", value: undefined, delayMs }],
      });
      expect(result.outcome.status).toBe(
        delayMs < 50 ? "ready" : "cleanup_failed",
      );
      expect(finishedAt).toBe(Math.min(delayMs, 50));
    },
  );
  test("synchronous adapter throws are sanitized and still release the lease", async () => {
    const { result, rig } = await inspectRun({}, {}, (rig) => {
      rig.dependencies.agents.execute = () => {
        throw new Error("UNTRUSTED_SYNTHETIC_EXCEPTION");
      };
    });
    expect(result.outcome).toMatchObject({
      status: "failed",
      failure: { stage: "specification", code: "unexpected_exception" },
    });
    expect(JSON.stringify(result)).not.toContain(
      "UNTRUSTED_SYNTHETIC_EXCEPTION",
    );
    expect(rig.owned.size).toBe(0);
  });
  test.each(["issue", "response"] as const)(
    "a throwing %s validator becomes a domain failure",
    async (method) => {
      const { result, rig } = await inspectRun({}, {}, (rig) => {
        rig.dependencies.validation[method] = () => {
          throw new Error("UNTRUSTED_SYNTHETIC_EXCEPTION");
        };
      });
      expect(result.outcome).toMatchObject({
        status: "failed",
        failure: {
          code: "unexpected_exception",
          stage: method === "issue" ? "acquire" : "specification",
        },
      });
      expect(JSON.stringify(result)).not.toContain(
        "UNTRUSTED_SYNTHETIC_EXCEPTION",
      );
      expect(rig.owned.size).toBe(0);
    },
  );
  test("parallel workflow invocations keep clocks, scopes and usage separate", async () => {
    const runs = await Promise.all([
      inspectRun(),
      inspectRun({
        agents: { specification: [failure("specification", 0, true)] },
      }),
    ]);
    expect(runs.map((run) => run.result.outcome.status)).toEqual([
      "ready",
      "ready",
    ]);
    expect(runs.map((run) => run.result.usage.attempts)).toEqual([4, 5]);
    expect(runs.map((run) => run.finishedAt)).toEqual([0, 10]);
    for (const { rig } of runs)
      expect(rig.events.map((event) => event.sequence)).toEqual(
        rig.events.map((_, i) => i),
      );
  });
});

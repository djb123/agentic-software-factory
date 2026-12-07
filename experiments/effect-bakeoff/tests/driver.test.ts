import { setImmediate } from "node:timers/promises";
import { expect, test } from "vitest";
import type { AgentRequest, AgentRole } from "../shared/contracts.js";
import {
  Barrier,
  createFixtureRig,
  ReviewBarriers,
  syntheticIssue,
} from "../shared/fixtures.js";
import type { FixtureRig } from "../shared/fixtures.js";
import { drive } from "./driver.js";
import type { DriverContext } from "./driver.js";
import { scenarios } from "./scenarios.js";
import type { Scenario } from "./scenarios.js";

function scenario(name = "successful end-to-end workflow"): Scenario {
  const value = scenarios.find((s) => s.name === name);
  if (!value) throw new Error(`Missing frozen scenario: ${name}`);
  return value;
}

function setup(
  value = scenario(),
): DriverContext & { controller: AbortController } {
  const barriers = new ReviewBarriers();
  const rig = createFixtureRig({ ...value.plan, reviewBarriers: barriers });
  const controller = new AbortController();
  return {
    rig,
    barriers,
    controller,
    scenario: value,
    signal: controller.signal,
    cancel: () => {
      if (!controller.signal.aborted) rig.trace.cancelByHuman();
      controller.abort();
    },
    isFinished: () => false,
  };
}

// Service fragments only: no RunWorkflow, result fabrication, retries, revision
// decisions, acquisition/cleanup coordinator or common-suite registration.
async function probe(
  value: Scenario,
  fragment: (rig: FixtureRig, signal: AbortSignal) => Promise<void>,
): Promise<FixtureRig> {
  const context = setup(value);
  let finished = false;
  let failure: unknown;
  const pending = Promise.resolve()
    .then(() => fragment(context.rig, context.signal))
    .catch((error: unknown) => {
      failure = error;
    })
    .finally(() => {
      finished = true;
    });
  context.isFinished = () => finished;
  try {
    await drive(context);
    await pending;
    if (failure) throw failure;
    return context.rig;
  } finally {
    context.controller.abort();
    context.barriers.openAll();
    await pending;
    expect(context.rig.clock.pending).toBe(0);
    expect(context.rig.active).toBe(0);
  }
}

function request(role: AgentRole, revision: number): AgentRequest {
  return {
    runId: "driver-probe",
    operationId: `${role}:${revision}`,
    role,
    attempt: 1,
    revision,
    issue: syntheticIssue,
    specification: null,
    implementation: null,
    feedback: [],
  };
}

async function reviews(
  rig: FixtureRig,
  signal: AbortSignal,
  revision = 0,
  qaFirst = false,
): Promise<void> {
  const order: AgentRole[] = qaFirst
    ? ["qa", "code-review"]
    : ["code-review", "qa"];
  await Promise.all(
    order.map((role) =>
      rig.dependencies.agents.execute(request(role, revision), signal),
    ),
  );
}

test.each([false, true])(
  "new revision barriers after asynchronous progress stay at time zero (QA first: %s)",
  async (qaFirst) => {
    const checkpoints: number[] = [];
    const rig = await probe(scenario(), async (rig, signal) => {
      const deadline = new AbortController();
      const pending = rig.clock.sleep(100, deadline.signal).then(
        () => {
          checkpoints.push(rig.clock.now());
        },
        () => {},
      );
      try {
        await reviews(rig, signal, 0, qaFirst);
        await reviews(rig, signal, 1, qaFirst);
      } finally {
        deadline.abort();
        await pending;
      }
    });
    expect(rig.clock.now()).toBe(0);
    expect(checkpoints).toEqual([]);
    expect(rig.trace.calls.filter((c) => c.revision === 1)).toHaveLength(2);
    expect(
      rig.trace.calls.every((c) => c.startedAt === 0 && c.settledAt === 0),
    ).toBe(true);
  },
);

test("multiple consecutive immediate revision cycles all finish before any deadline advance", async () => {
  const rig = await probe(scenario(), async (rig, signal) => {
    const deadline = new AbortController();
    const pending = rig.clock.sleep(100, deadline.signal).catch(() => {});
    try {
      for (const revision of [0, 1, 2]) await reviews(rig, signal, revision);
    } finally {
      deadline.abort();
      await pending;
    }
  });
  expect(rig.clock.now()).toBe(0);
  expect(rig.trace.calls.map((c) => [c.revision, c.settledAt])).toEqual([
    [0, 0],
    [0, 0],
    [1, 0],
    [1, 0],
    [2, 0],
    [2, 0],
  ]);
});

test("gate cancellation after review barrier release precedes the 49 ms response", async () => {
  const rig = await probe(
    scenario("cancellation during gate execution"),
    async (rig, signal) => {
      await reviews(rig, signal);
      await rig.dependencies.gates.evaluate(0, signal).catch(() => {});
    },
  );
  expect(rig.trace.humanCancellation?.at).toBe(0);
  expect(rig.trace.calls.at(-1)).toMatchObject({
    stage: "quality-gate",
    status: "cancelled",
    abortedAt: 0,
    settledAt: 0,
  });
  expect(rig.clock.now()).toBe(0);
});

test("newly scheduled gate backoff is cancelled before its 10 ms retry eligibility", async () => {
  let backoffCompleted = false;
  const rig = await probe(
    scenario("cancellation during gate backoff prevents retry"),
    async (rig, signal) => {
      await reviews(rig, signal);
      await rig.dependencies.gates.evaluate(0, signal);
      await rig.clock.sleep(10, signal).then(
        () => {
          backoffCompleted = true;
        },
        () => {},
      );
    },
  );
  expect(backoffCompleted).toBe(false);
  expect(rig.trace.humanCancellation?.at).toBe(0);
  expect(
    rig.trace.calls.filter((c) => c.stage === "quality-gate"),
  ).toHaveLength(1);
  expect(rig.clock.now()).toBe(0);
});

test("stable coordination permits legitimate virtual timers, including zero-duration waits", async () => {
  const times: number[] = [];
  await probe(scenario(), async (rig, signal) => {
    for (const delay of [0, 10, 20, 49, 100, 1_000]) {
      await rig.clock.sleep(delay, signal);
      times.push(rig.clock.now());
    }
  });
  expect(times).toEqual([0, 10, 30, 79, 179, 1_179]);
});

test("a stalled reviewer still permits its legitimate deadline to advance", async () => {
  const rig = await probe(scenario(), async (rig) => {
    const operation = new AbortController();
    const pending = rig.dependencies.agents.execute(
      request("qa", 0),
      operation.signal,
    );
    await rig.clock.sleep(100, operation.signal);
    operation.abort();
    await pending;
  });
  expect(rig.clock.now()).toBe(100);
  expect(rig.trace.calls[0]).toMatchObject({
    status: "cancelled",
    abortedAt: 100,
  });
});

test("a scheduled human checkpoint advances even when no virtual timer exists", async () => {
  const rig = await probe(
    scenario("same-checkpoint human cancellation precedes timeout"),
    async (_rig, signal) => {
      await new Barrier().wait(signal).catch(() => {});
    },
  );
  expect(rig.clock.now()).toBe(100);
  expect(rig.trace.humanCancellation?.at).toBe(100);
});

test("agent-entry cancellation is delivered before operation time advances", async () => {
  const rig = await probe(
    scenario("cancellation during execution"),
    async (rig, signal) => {
      await rig.dependencies.agents.execute(
        request("specification", 0),
        signal,
      );
    },
  );
  expect(rig.trace.humanCancellation?.at).toBe(0);
  expect(rig.trace.calls[0]).toMatchObject({
    status: "cancelled",
    abortedAt: 0,
  });
});

test("progress across event-loop turns is rechecked before advancing time", async () => {
  const rig = await probe(scenario(), async (rig, signal) => {
    const deadline = new AbortController();
    const pending = rig.clock.sleep(100, deadline.signal).catch(() => {});
    try {
      await reviews(rig, signal);
      // Each turn has actual observable progress; no scheduler-specific hook.
      for (let revision = 1; revision <= 2; revision++) {
        await setImmediate();
        await reviews(rig, signal, revision);
      }
    } finally {
      deadline.abort();
      await pending;
    }
  });
  expect(rig.clock.now()).toBe(0);
});

test("stalled coordination with one reviewer and no timer is rejected", async () => {
  const context = setup();
  const pending = context.rig.dependencies.agents.execute(
    request("qa", 0),
    context.signal,
  );
  try {
    await expect(drive(context)).rejects.toThrow(/stalled.*no virtual timer/i);
    expect(context.rig.clock.now()).toBe(0);
    expect(context.barriers.pending).toBe(1);
  } finally {
    context.controller.abort();
    await pending;
  }
});

test("continuous observable progress cannot evade the shared checkpoint bound", async () => {
  const context = setup();
  let turns = 0;
  const pending = (async () => {
    while (!context.signal.aborted) {
      await setImmediate();
      if (context.signal.aborted) break;
      context.rig.dependencies.emit({
        type: "workflow.started",
        runId: "bound-probe",
        sequence: turns++,
        at: 0,
      });
    }
  })();
  try {
    await expect(drive(context)).rejects.toThrow(
      /bounded deterministic driver/,
    );
    expect(turns).toBeLessThanOrEqual(201);
    expect(context.rig.clock.now()).toBe(0);
  } finally {
    context.controller.abort();
    await pending;
  }
});

test.each([false, true])(
  "same-checkpoint human cancellation is synchronous before deadline/response continuations (deadline first: %s)",
  async (deadlineFirst) => {
    const seen: {
      kind: string;
      at: number;
      human: boolean;
      expired: boolean;
    }[] = [];
    await probe(
      scenario("same-checkpoint human cancellation precedes timeout"),
      async (rig, signal) => {
        const waits = (
          deadlineFirst ? ["deadline", "response"] : ["response", "deadline"]
        ).map((kind) =>
          rig.clock.sleep(100, signal).then(() => {
            seen.push({
              kind,
              at: rig.clock.now(),
              human: signal.aborted,
              expired: rig.clock.now() >= 100,
            });
          }),
        );
        await Promise.all(waits);
      },
    );
    expect(seen).toHaveLength(2);
    expect(seen.every((s) => s.at === 100 && s.human && s.expired)).toBe(true);
  },
);

test.each([49, 50, 51])(
  "response/deadline boundary stays exact for %s ms service",
  async (delay) => {
    const seen: number[] = [];
    await probe(scenario(), async (rig) => {
      const scope = new AbortController();
      const response = rig.clock.sleep(delay, scope.signal).then(
        () => {
          seen.push(rig.clock.now());
        },
        () => {},
      );
      const deadline = rig.clock.sleep(50, scope.signal).then(
        () => {
          seen.push(rig.clock.now());
        },
        () => {},
      );
      await Promise.race([response, deadline]);
      scope.abort();
      await Promise.all([response, deadline]);
    });
    expect(seen).toEqual(delay === 50 ? [50, 50] : [Math.min(delay, 50)]);
  },
);

test("later cancellation after stopping retains the failure witness and permits independent cleanup timing", async () => {
  let cleanupAborted = true;
  const rig = await probe(
    scenario(
      "later cancellation does not overwrite latched failure or cancel cleanup",
    ),
    async (rig, signal) => {
      const result = await rig.dependencies.agents.execute(
        request("specification", 0),
        signal,
      );
      if (result.status !== "failed")
        throw new Error("Expected scripted failure");
      rig.dependencies.emit({
        type: "workflow.stopping",
        runId: "stop-probe",
        sequence: 0,
        at: rig.clock.now(),
        outcome: { status: "failed", failure: result.failure },
      });
      const cleanup = new AbortController();
      await rig.clock.sleep(20, cleanup.signal);
      cleanupAborted = cleanup.signal.aborted;
    },
  );
  expect(rig.trace.humanCancellation?.at).toBe(0);
  expect(rig.events[0]).toMatchObject({
    type: "workflow.stopping",
    outcome: { status: "failed" },
  });
  expect(cleanupAborted).toBe(false);
  expect(rig.clock.now()).toBe(20);
});

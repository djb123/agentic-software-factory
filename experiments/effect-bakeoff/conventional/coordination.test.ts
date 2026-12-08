import { expect, test } from "vitest";
import type { AgentExecution } from "../shared/contracts.js";
import {
  Barrier,
  syntheticFailure,
  syntheticResponse,
} from "../shared/fixtures.js";
import { assertQuiescent, privateCase } from "./test-support.js";

// Both service promises are resolved synchronously at one checkpoint, in either
// order. The workflow must arbitrate already-observable failures by role priority.
test.each([
  { qaFirst: false, codeFails: true },
  { qaFirst: true, codeFails: true },
  { qaFirst: false, codeFails: false },
  { qaFirst: true, codeFails: false },
])(
  "simultaneous review results, QA first=$qaFirst, code fails=$codeFails",
  async ({ qaFirst, codeFails }) => {
    const completionOrder: string[] = [];
    const { rig, human, result } = await privateCase(
      {
        agents: {
          "code-review": [
            codeFails
              ? { kind: "failure", failure: syntheticFailure("code-review") }
              : { kind: "value", value: syntheticResponse("code-review") },
          ],
          qa: [{ kind: "failure", failure: syntheticFailure("qa") }],
        },
      },
      (rig) => {
        const execute = rig.dependencies.agents.execute;
        const completions: { role: string; finish(): void }[] = [];
        rig.dependencies.agents.execute = async (request, signal) => {
          const result = await execute(request, signal);
          if (request.role !== "code-review" && request.role !== "qa")
            return result;
          return new Promise<AgentExecution>((resolve) => {
            completions.push({
              role: request.role,
              finish: () => resolve(result),
            });
            if (completions.length === 2) {
              completions.sort((a, b) =>
                qaFirst
                  ? b.role.localeCompare(a.role)
                  : a.role.localeCompare(b.role),
              );
              for (const completion of completions) {
                completionOrder.push(completion.role);
                completion.finish();
              }
            }
          });
        };
      },
    );
    expect(completionOrder).toEqual(
      qaFirst ? ["qa", "code-review"] : ["code-review", "qa"],
    );
    expect(result.outcome).toMatchObject({
      status: "failed",
      failure: { stage: codeFails ? "code-review" : "qa" },
    });
    expect(
      rig.trace.calls.filter((c) => c.stage === "quality-gate"),
    ).toHaveLength(0);
    if (!codeFails)
      expect(
        rig.trace.validations.filter((call) => call.role === "code-review"),
      ).toHaveLength(0);
    await assertQuiescent(rig, human, result);
  },
);

test("review task failure cancels a sibling backoff without starting its retry", async () => {
  const { rig, human, result } = await privateCase({
    agents: {
      "code-review": [
        {
          kind: "failure",
          failure: syntheticFailure("code-review"),
          delayMs: 5,
        },
      ],
      qa: [{ kind: "failure", failure: syntheticFailure("qa", "transient") }],
    },
  });
  expect(result.outcome).toMatchObject({
    status: "failed",
    failure: { stage: "code-review" },
  });
  expect(rig.count("qa")).toBe(1);
  expect(rig.events.find((e) => e.type === "workflow.stopping")?.at).toBe(5);
  await assertQuiescent(rig, human, result);
});

test("a throwing reviewer validator cancels and joins its sibling before release", async () => {
  const { rig, human, result } = await privateCase(
    {
      agents: {
        qa: [
          { kind: "value", value: syntheticResponse("qa"), delayMs: 10_000 },
        ],
      },
    },
    (rig) => {
      const response = rig.dependencies.validation.response;
      rig.dependencies.validation.response = (role, value) => {
        if (role === "code-review")
          throw new Error("UNTRUSTED_VALIDATOR_DETAIL");
        return response(role, value);
      };
    },
  );
  expect(result.outcome).toMatchObject({
    status: "failed",
    failure: { stage: "code-review", code: "unexpected_exception" },
  });
  expect(JSON.stringify(result)).not.toContain("UNTRUSTED_VALIDATOR_DETAIL");
  const qa = rig.trace.calls.find((c) => c.stage === "qa")!;
  const cleanup = rig.trace.calls.find((c) => c.stage === "cleanup")!;
  expect(qa.status).toBe("cancelled");
  expect(qa.settledOrder!).toBeLessThan(cleanup.startedOrder);
  await assertQuiescent(rig, human, result);
});

test("late acquisition transfer after cancellation is still released exactly once", async () => {
  const { rig, human, result } = await privateCase({}, (rig, human) => {
    const acquire = rig.dependencies.resources.acquire;
    rig.dependencies.resources.acquire = async (signal) => {
      const result = await acquire(signal);
      human.abort("UNTRUSTED_HUMAN_REASON");
      return result;
    };
  });
  expect(result.outcome).toEqual({ status: "cancelled", reason: "human" });
  expect(rig.count("specification")).toBe(0);
  expect(rig.trace.calls.filter((c) => c.stage === "cleanup")).toHaveLength(1);
  expect(rig.owned.size).toBe(0);
  expect(JSON.stringify(result)).not.toContain("UNTRUSTED_HUMAN_REASON");
  await assertQuiescent(rig, human, result);
});

test.each([49, 50, 51])("cleanup boundary at %s ms", async (delayMs) => {
  const { rig, human, result } = await privateCase({
    release: [{ kind: "value", value: undefined, delayMs }],
  });
  expect(result.outcome.status).toBe(delayMs < 50 ? "ready" : "cleanup_failed");
  if (result.outcome.status === "cleanup_failed")
    expect(result.outcome.primary.status).toBe("ready");
  expect(rig.clock.now()).toBe(Math.min(delayMs, 50));
  expect(
    rig.events.filter((e) => e.type === "resource.release.finished"),
  ).toHaveLength(1);
  await assertQuiescent(rig, human, result);
});

test("human cancellation at an exact review deadline wins over failure and timeout", async () => {
  const { rig, human, result } = await privateCase(
    {
      agents: {
        "code-review": [
          {
            kind: "failure",
            failure: syntheticFailure("code-review"),
            delayMs: 100,
          },
        ],
        qa: [{ kind: "value", value: syntheticResponse("qa"), delayMs: 100 }],
      },
    },
    (rig, human) => {
      const advance = rig.clock.advanceTo.bind(rig.clock);
      rig.clock.advanceTo = (at) => {
        advance(at);
        if (at === 100) human.abort();
      };
    },
  );
  expect(result.outcome).toEqual({ status: "cancelled", reason: "human" });
  expect(rig.events.find((e) => e.type === "workflow.stopping")?.at).toBe(100);
  await assertQuiescent(rig, human, result);
});

test("a later cancellation cannot replace a failure while cleanup waits", async () => {
  const releaseBarrier = new Barrier();
  const { rig, human, result } = await privateCase(
    {
      agents: {
        specification: [
          { kind: "failure", failure: syntheticFailure("specification") },
        ],
      },
      release: [{ kind: "value", value: undefined, barrier: releaseBarrier }],
    },
    (rig, human) => {
      const release = rig.dependencies.resources.release;
      rig.dependencies.resources.release = (lease, signal) => {
        const pending = release(lease, signal);
        human.abort();
        releaseBarrier.open();
        return pending;
      };
    },
  );
  expect(result.outcome).toMatchObject({
    status: "failed",
    failure: { stage: "specification" },
  });
  expect(
    rig.trace.calls.find((c) => c.stage === "cleanup")?.abortedAt,
  ).toBeNull();
  await assertQuiescent(rig, human, result);
});

test("human cancellation interrupts review backoff and the running sibling", async () => {
  const { rig, human, result } = await privateCase(
    {
      agents: {
        "code-review": [
          {
            kind: "failure",
            failure: syntheticFailure("code-review", "transient"),
          },
        ],
        qa: [
          { kind: "value", value: syntheticResponse("qa"), delayMs: 10_000 },
        ],
      },
    },
    (rig, human) => {
      const emit = rig.dependencies.emit;
      rig.dependencies.emit = (event) => {
        emit(event);
        if (event.type === "retry.scheduled" && event.stage === "code-review") {
          rig.trace.cancelByHuman();
          human.abort();
        }
      };
    },
  );
  expect(result.outcome).toEqual({ status: "cancelled", reason: "human" });
  expect(rig.count("code-review")).toBe(1);
  expect(rig.trace.calls.find((call) => call.stage === "qa")?.status).toBe(
    "cancelled",
  );
  await assertQuiescent(rig, human, result);
});

test("every retry and revision gets a fresh service signal", async () => {
  const transientGate = {
    kind: "failure" as const,
    failure: syntheticFailure("quality-gate", "transient"),
  };
  const { rig, human, result } = await privateCase({
    acquire: [
      { kind: "failure", failure: syntheticFailure("acquire", "transient") },
    ],
    agents: {
      specification: [
        {
          kind: "failure",
          failure: syntheticFailure("specification", "transient"),
        },
      ],
    },
    gates: [
      transientGate,
      { kind: "value", value: { checks: [{ name: "check", passed: false }] } },
      transientGate,
    ],
  });
  expect(result.outcome.status).toBe("ready");
  expect(result.revisions).toBe(1);
  expect(new Set(rig.trace.calls.map((call) => call.signal)).size).toBe(
    rig.trace.calls.length,
  );
  expect(rig.trace.calls.every((call) => call.signal !== human.signal)).toBe(
    true,
  );
  await assertQuiescent(rig, human, result);
});

test("overall deadline clips gate backoff and prevents another attempt", async () => {
  const delayed = (role: "builder" | "code-review" | "qa", delays: number[]) =>
    delays.map((delayMs) => ({
      kind: "value" as const,
      value: syntheticResponse(role),
      delayMs,
    }));
  const negativeGate = {
    kind: "value" as const,
    value: { checks: [{ name: "check", passed: false }] },
    delayMs: 49,
  };
  const { rig, human, result } = await privateCase({
    agents: {
      specification: [
        {
          kind: "failure",
          failure: syntheticFailure("specification", "transient"),
          delayMs: 99,
        },
        {
          kind: "failure",
          failure: syntheticFailure("specification", "transient"),
          delayMs: 99,
        },
        {
          kind: "value",
          value: syntheticResponse("specification"),
          delayMs: 99,
        },
      ],
      builder: delayed("builder", [99, 99, 99]),
      "code-review": delayed("code-review", [99, 99, 49]),
      qa: delayed("qa", [99, 99, 49]),
    },
    gates: [
      negativeGate,
      negativeGate,
      {
        kind: "failure",
        failure: syntheticFailure("quality-gate", "transient"),
        delayMs: 21,
      },
    ],
  });
  expect(result.outcome).toEqual({
    status: "timeout",
    stage: "workflow",
    operationId: null,
  });
  expect(
    rig.events.find((event) => event.type === "workflow.stopping")?.at,
  ).toBe(1000);
  expect(
    rig.trace.calls.filter((call) => call.stage === "quality-gate"),
  ).toHaveLength(3);
  expect(
    rig.trace.calls
      .filter((call) => call.stage !== "cleanup")
      .every((call) => call.startedAt < 1000),
  ).toBe(true);
  await assertQuiescent(rig, human, result);
});

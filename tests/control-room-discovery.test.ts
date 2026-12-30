import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  decodeCommand,
  discoveryOwner,
} from "../src/control-room/discovery.js";
import { pairingState } from "../src/control-room/pairing.js";
import { openInteraction } from "../src/cli/controller.js";
import { scenario } from "../src/cli/fixtures.js";
import { desktopSimulation } from "../src/discovery/policy.js";
import { sessionStatus } from "../src/discovery/status.js";
import type { Command, Intent } from "../src/control-room/protocol.js";

const start: Command = {
  requestId: "r1",
  expectedVersion: 0,
  sessionId: null,
  expectedRevision: null,
  action: { type: "start-demo", fixtureId: "idea" },
};
describe("local Discovery transport", () => {
  const cases = (["idea", "42", "42@r1"] as const).flatMap(
    (fixtureId) =>
      [
        { fixtureId, host: "browser", policy: undefined },
        { fixtureId, host: "desktop", policy: desktopSimulation },
      ] as const,
  );
  it.each(cases)(
    "$host matches core and headless $fixtureId through exact review",
    ({ fixtureId, policy }) => {
      const owner = discoveryOwner(policy);
      owner.execute(
        {
          ...start,
          requestId: "1",
          action: { type: "start-demo", fixtureId },
        },
        0,
      );
      const core = openInteraction(scenario(fixtureId));
      const actions: Intent[] =
        fixtureId === "42@r1"
          ? [{ type: "review" }]
          : [
              { type: "discuss", questionId: "a-access" },
              { type: "defer", questionId: "a-access" },
              { type: "revisit", questionId: "a-access" },
              {
                type: "answer",
                questionId: "a-access",
                answer: { kind: "option", optionId: "owners" },
              },
              {
                type: "answer",
                questionId: "b-fields",
                answer: { kind: "option", optionId: "summary" },
              },
              {
                type: "answer",
                questionId: "c-empty",
                answer: { kind: "text", text: "Headers only" },
              },
              {
                type: "answer",
                questionId: "d-name",
                answer: {
                  kind: "text",
                  text: "report.csv\u001b\u202e<U+202E>\\u001b",
                },
              },
              { type: "draft" },
              { type: "review" },
              { type: "revisit", questionId: "a-access" },
              {
                type: "answer",
                questionId: "a-access",
                answer: { kind: "option", optionId: "members" },
              },
              { type: "refresh", questionId: "b-fields" },
            ];
      const events: {
        action: unknown;
        expectedRevision: number;
        elapsedMs: number;
      }[] = [];
      let exact: { index: number; issue: unknown } | undefined;
      function step(action: unknown) {
        const event = {
          action,
          expectedRevision: core.read(0).expected.revision,
          elapsedMs: 0,
        };
        events.push(event);
        const result = core.perform(event);
        expect(result.blocker).toBeUndefined();
        return result;
      }
      function compare() {
        const current = owner.state(0).current!;
        const view = sessionStatus(core.read(0));
        expect(current).toMatchObject({
          ...view,
          expected: { ...view.expected, sessionId: current.sessionId },
        });
        expect(JSON.stringify(current)).not.toContain("report.csv");
        return [events.length, view] as const;
      }
      const checks = [compare()];
      for (const [i, action] of actions.entries()) {
        const { current, version } = owner.state(0);
        const wire = decodeCommand(
          JSON.stringify({
            requestId: String(i + 2),
            expectedVersion: version,
            sessionId: current!.sessionId,
            expectedRevision: current!.revision,
            action,
          }),
        )!;
        const outcome = owner.execute(wire, 0);
        expect(outcome.accepted).toBe(true);
        if (action.type === "review") {
          const preview = step(action).preview!;
          expect(outcome.detail).toMatchObject({
            kind: "review",
            issue: preview.issue,
            operation: preview.operation,
            displaySequence: 1,
          });
          expect(JSON.stringify(outcome.detail)).not.toContain("approvalRef");
          expect(owner.execute(wire, 0).detail).toBeUndefined();
          exact = { index: events.length, issue: preview.issue };
          checks.push(compare());
          continue;
        }
        if (action.type === "draft" || action.type === "refresh") {
          step({
            type: "begin-proposal",
            proposal:
              action.type === "draft"
                ? { kind: "draft" }
                : { kind: "refresh", questionId: action.questionId },
          });
          step({ type: "respond" });
        } else step(action);
        checks.push(compare());
      }
      const cli = spawnSync(
        process.execPath,
        ["dist/cli/main.js", "demo", fixtureId, "--headless"],
        {
          encoding: "utf8",
          input: JSON.stringify({ schemaVersion: 1, events }),
        },
      );
      expect(cli.status, cli.stderr).toBe(0);
      const rows = cli.stdout
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line) as { view: unknown });
      expect(rows[exact!.index]).toMatchObject({
        preview: { issue: exact!.issue },
      });
      for (const [index, view] of checks)
        expect(rows[index]?.view).toEqual(view);
    },
  );
  it.each(["cancelled", "expired", "stale-revision"] as const)(
    "matches core and CLI on %s without exposing terminal content",
    (outcome) => {
      const owner = discoveryOwner();
      owner.execute(start, 0);
      const core = openInteraction(scenario("idea"));
      const event = {
        elapsedMs: outcome === "expired" ? 300001 : 0,
        expectedRevision: outcome === "stale-revision" ? 1 : 0,
        action:
          outcome === "cancelled"
            ? { type: "cancel" as const }
            : { type: "defer" as const, questionId: "a-access" },
      };
      const result = core.perform(event);
      const cli = spawnSync(
        process.execPath,
        ["dist/cli/main.js", "demo", "idea", "--headless"],
        {
          encoding: "utf8",
          input: JSON.stringify({ schemaVersion: 1, events: [event] }),
        },
      );
      expect(cli.status).toBe(outcome === "cancelled" ? 130 : 1);
      expect(JSON.parse(cli.stdout.trim().split("\n")[1]!)).toMatchObject({
        view: sessionStatus(result.view),
        ...(result.blocker ? { blocker: { code: result.blocker.code } } : {}),
      });
      const sessionId = owner.state(0).current!.sessionId;
      const reply = owner.execute(
        {
          requestId: "terminal",
          expectedVersion: 1,
          sessionId,
          expectedRevision: event.expectedRevision,
          action: event.action,
        },
        event.elapsedMs,
      );
      const state = owner.state(event.elapsedMs);
      if (outcome === "stale-revision") {
        expect(result.blocker?.code).toBe(outcome);
        expect(reply).toMatchObject({ status: 409, code: outcome });
        expect(state.current).toMatchObject({
          revision: 0,
          blockers: result.view.blockers,
        });
      } else {
        if (outcome === "expired")
          expect(result.blocker?.code).toBe("time-limit");
        else expect(result.view.review).toBe(outcome);
        expect(state).toMatchObject({
          current: null,
          previous: { sessionId, outcome },
        });
        expect(reply.detail).toBeUndefined();
      }
    },
  );

  it("rejects malformed, ambiguous and unauthorized intents", () => {
    const body = JSON.stringify(start);
    for (const input of [
      `{"requestId":"x",${body.slice(1)}`,
      body.replace("null", "0"),
      body.replace(":0", ":1e-400"),
      body.replace("idea", "other"),
      "{",
      JSON.stringify({ ...start, extra: true }),
      ...["approve", "publish", "respond", "verify", "authorize"].map((type) =>
        JSON.stringify({
          ...start,
          sessionId: "s",
          expectedRevision: 0,
          action: { type },
        }),
      ),
    ])
      expect(decodeCommand(input)).toBeUndefined();
  });
  it("serializes commands with idle renewal, re-pairing, replay and exact sample expiry", () => {
    let now = 0;
    const pair = pairingState(() => now);
    pair.ready();
    const auth = () => "Bearer " + pair.redeem(pair.reissue()!)!.bearer;
    const first = auth();
    const state = pair.snapshot(first, start)!.state;
    expect(state.timing.idleGeneration).toBe(2);
    expect(pair.renew(first, 1).status).toBe(409);
    now = 60000;
    expect(pair.snapshot(first, start)!.state.timing.idleGeneration).toBe(2);
    expect(
      pair.snapshot(first, { ...start, expectedVersion: 1 })!.result?.status,
    ).toBe(409);
    const second = auth();
    expect(pair.snapshot(first, start)).toBeUndefined();
    expect(pair.snapshot(second)!.state.timing.sample?.remainingMs).toBe(
      240000,
    );
    const cancel: Command = {
      requestId: "stop",
      expectedVersion: 1,
      sessionId: state.current!.sessionId,
      expectedRevision: 0,
      action: { type: "cancel" },
    };
    expect(
      pair.snapshot(second, { ...cancel, expectedRevision: 1 })!.result?.status,
    ).toBe(409);
    now = 300000;
    expect(pair.snapshot(second, cancel)).toMatchObject({
      result: { status: 410 },
      state: { current: null, previous: { outcome: "expired" } },
    });
    expect(
      pair.snapshot(second, { ...start, expectedVersion: 2, requestId: "new" })!
        .state.version,
    ).toBe(3);
    const next = pair.snapshot(second)!.state.current!;
    expect(
      pair.snapshot(second, {
        ...cancel,
        sessionId: next.sessionId,
        expectedVersion: 3,
      })!.state.previous?.outcome,
    ).toBe("cancelled");
  });
});

it("bounds launch history without evicting receipts or accepting another start", () => {
  const owner = discoveryOwner();
  owner.execute(start, 0);
  expect(
    owner.execute({ ...start, requestId: "replace", expectedVersion: 1 }, 1)
      .code,
  ).toBe("cancel-first");
  for (let i = 1; i < 256; i++) {
    const current = owner.state(i).current;
    const next: Command = {
      requestId: "cmd" + i,
      expectedVersion: i,
      sessionId: current?.sessionId ?? null,
      expectedRevision: current?.revision ?? null,
      action: current ? { type: "cancel" } : start.action,
    };
    expect(owner.execute(next, i).accepted).toBe(true);
  }
  const state = owner.state(256);
  expect(state.activity).toHaveLength(32);
  expect(state.receipts).toHaveLength(256);
  expect(
    owner.execute(
      { ...start, requestId: "overflow", expectedVersion: 256 },
      256,
    ).status,
  ).toBe(429);
  expect(owner.execute(start, 256)).toMatchObject({
    status: 200,
    accepted: false,
    receipt: { version: 1 },
  });
  expect(owner.state(256).current).toBeNull();
});

import { describe, expect, it, vi } from "vitest";
import { openInteraction } from "../src/cli/controller.js";
import {
  fixtureResponse,
  scenario,
  sessionLimits,
} from "../src/cli/fixtures.js";
import {
  machineLine,
  machineResult,
  terminalResult,
} from "../src/cli/presentation.js";
import { replayEvents } from "../src/cli/replay.js";
import { openDiscoverySession } from "../src/index.js";
import { candidate, event } from "./fixtures/factory-cli.js";

describe("Factory interaction controller", () => {
  it.each(["idea", "42"] as const)(
    "matches direct discovery replay for %s",
    (id) => {
      const fixture = scenario(id);
      const actual = openInteraction(fixture);
      const opened = openDiscoverySession(
        fixture.intake,
        sessionLimits,
        fixture.baseline,
      );
      if (!opened.ok) throw new Error(opened.blocker.code);
      const direct = opened.session;

      const events = [
        event(0, "discuss", { questionId: "a-access" }),
        event(0, "defer", {
          questionId: "a-access",
          reason: "Need a team decision",
        }),
        event(0, "revisit", { questionId: "a-access" }), // stale
        event(1, "begin-proposal", { proposal: { kind: "draft" } }),
        event(2, "respond"),
        event(3, "revisit", { questionId: "a-access" }),
        ...candidate()
          .slice(0, 4)
          .map((step) => ({
            ...step,
            expectedRevision: step.expectedRevision + 4,
          })),
        event(8, "revisit", { questionId: "a-access" }),
        event(9, "answer", {
          questionId: "a-access",
          answer: { kind: "option", optionId: "members" },
        }),
        event(10, "begin-proposal", {
          proposal: { kind: "refresh", questionId: "b-fields" },
        }),
        event(11, "respond"),
        event(12, "cancel"),
        event(13, "discuss", { questionId: "a-access" }),
      ];
      for (const [elapsedMs, step] of events.entries()) {
        const view = direct.read(elapsedMs);
        const expected = { ...view.expected, revision: step.expectedRevision };
        const action = step.action as { type: string };
        const result = direct.dispatch(
          action.type === "respond"
            ? {
                type: "submit-proposal",
                expected,
                payload: fixtureResponse(view),
              }
            : { ...action, expected },
          elapsedMs,
        );
        expect(actual.perform({ ...step, elapsedMs })).toEqual(
          result.ok
            ? {
                view: result.view,
                ...(result.discussion ? { discussion: result.discussion } : {}),
              }
            : { view: direct.read(elapsedMs), blocker: result.blocker },
        );
      }
      expect(actual.read(events.length).review).toBe("cancelled");
    },
  );

  it.each(["idea", "42"] as const)(
    "separates exact review, two decisions, and verified write for %s",
    (id) => {
      const fixture = scenario(id);
      const write = vi.spyOn(fixture.adapter, "write");
      const read = vi.spyOn(fixture.adapter, "readIssue");
      const controller = openInteraction(fixture);
      for (const step of candidate())
        expect(controller.perform(step).blocker).toBeUndefined();

      expect(controller.perform(event(6, "approve")).blocker?.code).toBe(
        "preview-mismatch",
      );
      const preview = controller.perform(event(6, "review")).preview;
      expect(preview?.issue).toMatchObject({
        title: "Project export",
        criterionIds: ["AC-1", "AC-2", "AC-3", "AC-4", "AC-5"],
      });
      expect(preview?.operation).toBe(id === "idea" ? "create" : "update");
      expect(preview?.issue.body).toContain(
        '"statement": "Downloaded filename: summary.csv"',
      );
      expect(preview?.criterionChanges.changed).toEqual(
        id === "42" ? ["AC-2", "AC-3"] : [],
      );
      expect(controller.perform(event(6, "authorize")).blocker?.code).toBe(
        "content-approval-required",
      );
      expect(
        machineResult(controller.perform(event(6, "approve"))),
      ).toMatchObject({ recorded: "content" });
      expect(controller.perform(event(6, "publish")).blocker?.code).toBe(
        "publication-authorization-required",
      );
      expect(write).not.toHaveBeenCalled();
      expect(controller.perform(event(6, "authorize")).recorded).toBe(
        "publication",
      );
      expect(write).not.toHaveBeenCalled();
      const { snapshot } = controller.perform(event(6, "publish"));
      expect(write).toHaveBeenCalledExactlyOnceWith({
        operation: preview?.operation,
        basis: preview?.basis,
        issue: preview?.issue,
      });
      expect(read).toHaveBeenCalledExactlyOnceWith(
        "example/product",
        id === "idea" ? "created-1" : id,
      );
      expect(snapshot).toMatchObject({
        source: {
          system: "fixture",
          id: id === "idea" ? "created-1" : id,
          revision: "fixture-r1",
        },
        scopeIds: preview?.issue.scopeIds,
        criterionIds: preview?.issue.criterionIds,
      });
      expect(controller.perform(event(6, "publish")).blocker?.code).toBe(
        "already-published",
      );
      expect(write).toHaveBeenCalledTimes(1);
    },
  );

  it("verifies the exact baseline without questions, approval, or writes", () => {
    const fixture = scenario("42@r1");
    const write = vi.spyOn(fixture.adapter, "write");
    const controller = openInteraction(fixture);
    expect(controller.read(0)).toMatchObject({
      review: "existing-baseline",
      decisions: [],
      nextQuestion: null,
      attemptsUsed: 0,
    });
    expect(controller.perform(event(0, "review")).preview?.operation).toBe(
      "verify",
    );
    expect(controller.perform(event(0, "approve")).blocker?.code).toBe(
      "wrong-operation",
    );
    expect(controller.perform(event(0, "verify")).snapshot).toEqual(
      fixture.baseline?.snapshot,
    );
    expect(write).not.toHaveBeenCalled();
  });

  it("distinguishes literal markers in terminal review without changing approved bytes", () => {
    const fixture = scenario("idea");
    const write = vi.spyOn(fixture.adapter, "write");
    const controller = openInteraction(fixture);
    const filename = "export<U+202E>\u202e.csv";
    for (const step of candidate(filename)) controller.perform(step);

    const result = controller.perform(event(6, "review"));
    const issue = result.preview?.issue;
    expect(issue?.body).toContain(`Downloaded filename: ${filename}`);
    expect(terminalResult(result)).toContain(
      "Downloaded filename: export<<U+202E><U+202E>.csv",
    );
    const json = machineLine(machineResult(result));
    expect(json).not.toContain("\u202e");
    expect(JSON.parse(json)).toMatchObject({ preview: { issue } });
    for (const action of ["approve", "authorize", "publish"]) {
      expect(controller.perform(event(6, action)).blocker).toBeUndefined();
    }
    expect(write).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ issue }),
    );
  });

  it("requires fresh protected decisions after a stale preview or changed decisions", () => {
    const fixture = scenario("idea");
    const write = vi.spyOn(fixture.adapter, "write");
    const controller = openInteraction(fixture);
    for (const step of candidate()) controller.perform(step);
    controller.perform(event(6, "review"));
    controller.perform(event(6, "approve"));
    controller.perform(event(6, "authorize"));
    controller.perform(
      event(6, "answer", {
        questionId: "d-name",
        answer: { kind: "text", text: "new.csv" },
      }),
    );
    expect(controller.perform(event(6, "publish")).blocker?.code).toBe(
      "stale-revision",
    );
    expect(controller.perform(event(7, "publish")).blocker?.code).toBe(
      "review-unavailable",
    );
    controller.perform(
      event(7, "begin-proposal", { proposal: { kind: "draft" } }),
    );
    controller.perform(event(8, "respond"));
    expect(controller.perform(event(9, "approve")).blocker?.code).toBe(
      "preview-mismatch",
    );
    expect(
      controller.perform(event(9, "review")).preview?.issue.body,
    ).toContain("new.csv");
    expect(controller.perform(event(9, "authorize")).blocker?.code).toBe(
      "content-approval-required",
    );
    expect(controller.perform(event(9, "publish")).blocker?.code).toBe(
      "publication-authorization-required",
    );
    expect(write).not.toHaveBeenCalled();
  });

  it("keeps pending and rejected replacements inspectable but never publishable", () => {
    const fixture = scenario("idea");
    const write = vi.spyOn(fixture.adapter, "write");
    const controller = openInteraction({
      ...fixture,
      propose: (view) =>
        view.attemptsUsed === 1 ? fixtureResponse(view) : null,
    });
    for (const step of candidate()) controller.perform(step);
    controller.perform(event(6, "review"));
    controller.perform(event(6, "approve"));
    controller.perform(event(6, "authorize"));
    controller.perform(
      event(6, "begin-proposal", { proposal: { kind: "draft" } }),
    );
    expect(controller.perform(event(7, "publish")).blocker?.code).toBe(
      "proposal-pending",
    );
    expect(controller.perform(event(7, "review"))).toMatchObject({
      inspectDraft: true,
      blocker: { code: "proposal-pending" },
    });
    expect(controller.perform(event(7, "respond")).blocker?.code).toBe(
      "invalid-proposal",
    );
    expect(controller.perform(event(8, "review"))).toMatchObject({
      inspectDraft: true,
      blocker: { code: "invalid-proposal" },
    });
    expect(controller.perform(event(8, "publish"))).toMatchObject({
      blocker: { code: "invalid-proposal" },
    });
    expect(write).not.toHaveBeenCalled();
  });

  it("blocks protected decisions for incomplete, expired, or cancelled sessions", () => {
    const fixture = scenario("idea");
    const write = vi.spyOn(fixture.adapter, "write");
    const controller = openInteraction(fixture);
    expect(controller.perform(event(0, "approve")).blocker?.code).toBe(
      "unresolved-decision",
    );
    for (const step of candidate()) controller.perform(step);
    expect(controller.perform(event(6, "review")).preview).toBeDefined();
    expect(
      controller.perform(event(6, "approve", { token: "forged" })).blocker
        ?.code,
    ).toBe("invalid-command");
    const expiry = sessionLimits.maxDurationMs + 1;
    expect(
      controller.perform(event(6, "approve", {}, expiry)).blocker?.code,
    ).toBe("time-limit");
    expect(controller.perform(event(6, "cancel", {}, expiry)).view.review).toBe(
      "cancelled",
    );
    expect(
      controller.perform(event(7, "publish", {}, expiry)).blocker?.code,
    ).toBe("cancelled");
    expect(write).not.toHaveBeenCalled();
  });

  it.each(["uncertain receipt", "mismatched read-back"])(
    "never retries a %s",
    (kind) => {
      const fixture = scenario("idea");
      const original = fixture.adapter.write;
      const write = vi.spyOn(fixture.adapter, "write");
      if (kind === "uncertain receipt") {
        write.mockImplementation((request) => {
          original(request);
          throw new Error("private error");
        });
      } else {
        vi.spyOn(fixture.adapter, "readIssue").mockReturnValue({
          title: "mismatch",
        });
      }

      const controller = openInteraction(fixture);
      for (const step of candidate()) controller.perform(step);
      for (const step of ["review", "approve", "authorize"])
        controller.perform(event(6, step));
      const result = controller.perform(event(6, "publish"));
      expect(result.blocker?.code).toBe("reconciliation-required");
      expect(result.snapshot).toBeUndefined();
      expect(JSON.stringify(machineResult(result))).not.toContain(
        "private error",
      );
      expect(controller.perform(event(6, "review")).blocker?.code).toBe(
        "reconciliation-required",
      );
      expect(controller.perform(event(6, "publish")).blocker?.code).toBe(
        "reconciliation-required",
      );
      expect(write).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["write-conflict", "reconciliation-required"] as const)(
    "stops replay on %s before another action can replace the terminal result",
    (code) => {
      const fixture = scenario("idea");
      const write = vi.spyOn(fixture.adapter, "write");
      if (code === "write-conflict") {
        write.mockReturnValue({ status: "conflict" });
      } else {
        vi.spyOn(fixture.adapter, "readIssue").mockReturnValue(null);
      }
      const controller = openInteraction(fixture);
      const perform = vi.fn(controller.perform);
      const report = vi.fn();
      const events = [
        ...candidate(),
        event(6, "review"),
        event(6, "approve"),
        event(6, "authorize"),
        event(6, "publish"),
        event(6, "status"),
        event(6, "cancel"),
      ];

      expect(replayEvents(events, perform, report)).toBe(1);
      expect(perform).toHaveBeenCalledTimes(10);
      expect(report).toHaveBeenCalledTimes(10);
      expect(report).toHaveBeenLastCalledWith(
        expect.objectContaining({ blocker: expect.objectContaining({ code }) }),
        9,
      );
      expect(report.mock.lastCall?.[0]).not.toHaveProperty("snapshot");
      expect(write).toHaveBeenCalledTimes(1);
    },
  );
});

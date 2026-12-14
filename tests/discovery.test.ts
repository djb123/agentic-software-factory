import { describe, expect, it } from "vitest";
import { discoveryLimitCeilings, openDiscoverySession } from "../src/index.js";
import type {
  DiscoveryCommand,
  DiscoveryIntake,
  DiscoveryLimits,
  DiscoveryQuestion,
  DiscoverySession,
  DiscoveryView,
} from "../src/index.js";
import {
  access,
  baseline,
  discoveryIntake,
  draftContent,
  empty,
  fields,
  fixtureLimits,
  name,
  refreshedFields,
} from "./fixtures/discovery.js";

type Command = DiscoveryCommand extends infer C
  ? C extends DiscoveryCommand
    ? Omit<C, "expected">
    : never
  : never;

function open(
  input = discoveryIntake("idea"),
  limits: DiscoveryLimits = fixtureLimits,
  trusted: unknown = null,
) {
  const result = openDiscoverySession(input, limits, trusted);
  if (!result.ok) throw new Error(result.blocker.code);
  return result.session;
}

function send(session: DiscoverySession, command: Command, time = 0) {
  return session.dispatch(
    { ...command, expected: session.read(time).expected },
    time,
  );
}

function ok(
  session: DiscoverySession,
  command: Command,
  time = 0,
): DiscoveryView {
  const result = send(session, command, time);
  if (!result.ok) throw new Error(result.blocker.code);
  return result.view;
}

function textAnswer(
  session: DiscoverySession,
  questionId: string,
  answer: string,
) {
  return ok(session, {
    type: "answer",
    questionId,
    answer: { kind: "text", text: answer },
  });
}

function recordOption(
  session: DiscoverySession,
  questionId: string,
  optionId: string,
) {
  return ok(session, {
    type: "answer",
    questionId,
    answer: { kind: "option", optionId },
  });
}

function propose(session: DiscoverySession, content = draftContent) {
  ok(session, { type: "begin-proposal", proposal: { kind: "draft" } });
  return ok(session, { type: "submit-proposal", payload: content });
}

function status(view: DiscoveryView, questionId: string) {
  return view.decisions.find(({ question }) => question.id === questionId)
    ?.status;
}

function expectBlocked(result: unknown, code: string) {
  expect(result).toMatchObject({
    ok: false,
    blocker: { code, nextAction: expect.any(String) },
  });
}

describe.each(["idea", "issue"] as const)(
  "Simulation: %s entry point",
  (kind) => {
    it("runs the same discovery, draft and revisit trace without granting approval", () => {
      const session = open(
        discoveryIntake(kind),
        fixtureLimits,
        kind === "issue" ? baseline : null,
      );
      const first = session.read(0);
      expect(first.simulation).toBe(true);
      expect(first.expected.origin.kind).toBe(kind);
      expect(first.nextQuestion).toMatchObject({
        ...access,
        evidence: [
          { kind: "observed-fact", id: "existing" },
          { kind: "assumption", id: "size-assumption" },
        ],
      });
      const discussion = send(session, {
        type: "discuss",
        questionId: access.id,
      });
      expect(discussion).toEqual({
        ok: true,
        view: first,
        discussion: first.nextQuestion,
      });
      expect(status(first, access.id)).toEqual({ kind: "unanswered" });

      const deferred = ok(session, {
        type: "defer",
        questionId: access.id,
        reason: "Check who needs the file.",
      });
      expect(deferred.nextQuestion?.id).toBe(name.id);
      expect(deferred.blockers.map(({ code }) => code)).toContain(
        "deferred-decision",
      );
      expectBlocked(
        send(session, {
          type: "answer",
          questionId: fields.id,
          answer: { kind: "option", optionId: "summary" },
        }),
        "unavailable-question",
      );
      expect(
        textAnswer(session, name.id, "Keep summary.csv").nextQuestion,
      ).toBeNull();
      expect(propose(session)).toMatchObject({
        review: "incomplete",
        draft: { provisionalCriterionIds: ["AC-2", "AC-3", "AC-4"] },
      });

      expect(recordOption(session, access.id, "members").nextQuestion?.id).toBe(
        fields.id,
      );
      expect(recordOption(session, fields.id, "summary").nextQuestion?.id).toBe(
        empty.id,
      );
      textAnswer(session, empty.id, "Return only the header row.");
      const ready = propose(session);
      expect(ready).toMatchObject({
        review: "content-review",
        nextQuestion: null,
        draft: {
          simulation: true,
          provisionalCriterionIds: [],
          content: {
            outcome:
              "Project members can download a CSV copy of the project summary.",
            scope: [
              {
                id: "export",
                statement:
                  "Export summary totals as CSV for project members, including empty projects.",
              },
            ],
            criteria: [
              { id: "AC-1", statement: "Downloading a summary returns CSV." },
              {
                id: "AC-2",
                statement: "Any project member can download a project summary.",
                decisionIds: [access.id],
              },
              {
                id: "AC-3",
                requirementId: "empty",
                statement:
                  "Downloading the summary for an empty project returns a CSV containing only the header row.",
                decisionIds: [empty.id],
              },
              {
                id: "AC-4",
                statement:
                  "A member download includes project totals but no names.",
                decisionIds: [access.id, fields.id],
              },
              {
                id: "AC-5",
                statement: "A downloaded project summary is named summary.csv.",
                decisionIds: [name.id],
              },
            ],
          },
        },
      });
      expect(ready.draft).not.toHaveProperty("approvalRef");
      expect(ready.draft).not.toHaveProperty("workItem");
      expect(ready.draft).not.toHaveProperty("dispatch");
      expect(ready.draft?.basis.origin).toEqual(first.expected.origin);
      expect(ready.baseline).toEqual(kind === "issue" ? baseline : null);
      expect(recordOption(session, access.id, "members")).toEqual(ready);

      const reopened = ok(session, { type: "revisit", questionId: access.id });
      expect(reopened.draft).toBeNull();
      expect(reopened.nextQuestion?.id).toBe(access.id);
      expect(status(reopened, fields.id)).toEqual({ kind: "reconsider" });
      expect(status(reopened, empty.id)).toEqual({ kind: "reconsider" });
      expect(status(reopened, name.id)).toEqual({
        kind: "answered",
        answer: { kind: "text", text: "Keep summary.csv" },
      });
    });
  },
);

describe("Discovery decision boundaries", () => {
  it("refreshes a directly invalidated prompt and blocks its deferred transitive dependent", () => {
    const session = open();
    recordOption(session, access.id, "owners");
    recordOption(session, fields.id, "summary");
    ok(session, { type: "defer", questionId: empty.id });
    textAnswer(session, name.id, "Keep summary.csv");
    const updated = recordOption(session, access.id, "members");
    expect(status(updated, fields.id)?.kind).toBe("reconsider");
    expect(status(updated, empty.id)?.kind).toBe("reconsider");
    expect(updated.nextQuestion).toBeNull();
    expectBlocked(
      send(session, {
        type: "begin-proposal",
        proposal: { kind: "refresh", questionId: empty.id },
      }),
      "unavailable-question",
    );
    ok(session, {
      type: "begin-proposal",
      proposal: { kind: "refresh", questionId: fields.id },
    });
    const refreshed = ok(session, {
      type: "submit-proposal",
      payload: refreshedFields,
    });
    expect(refreshed.nextQuestion).toMatchObject({
      ...refreshedFields,
      id: fields.id,
      prerequisites: [access.id],
    });
    expectBlocked(
      send(session, {
        type: "answer",
        questionId: fields.id,
        answer: { kind: "option", optionId: "summary" },
      }),
      "invalid-command",
    );
    recordOption(session, fields.id, "totals");
    ok(session, {
      type: "begin-proposal",
      proposal: { kind: "refresh", questionId: empty.id },
    });
    const { id, prerequisites, blocking, ...unchangedPrompt } = empty;
    const reconsidered = ok(session, {
      type: "submit-proposal",
      payload: unchangedPrompt,
    });
    expect(reconsidered.nextQuestion).toMatchObject({
      id,
      prerequisites,
      blocking,
    });
    expect(status(reconsidered, id)?.kind).toBe("unanswered");
  });

  it("uses blocking-only stable prompts, with optional decisions visible", () => {
    const optional = { ...name, id: "0-optional", blocking: false };
    const session = open({
      ...discoveryIntake("idea"),
      questions: [optional, name, access],
    });
    expect(session.read(0).nextQuestion?.id).toBe(access.id);
    expect(recordOption(session, access.id, "owners").nextQuestion?.id).toBe(
      name.id,
    );
    expect(textAnswer(session, name.id, "Summary.csv").nextQuestion).toBeNull();
    expect(status(session.read(0), optional.id)?.kind).toBe("unanswered");
  });

  it.each<[string, readonly DiscoveryQuestion[]]>([
    ["duplicate question", [access, access]],
    ["invalid question ID", [{ ...access, id: "bad ID" }]],
    [
      "duplicate option",
      [{ ...access, options: [access.options[0]!, access.options[0]!] }],
    ],
    [
      "invalid option ID",
      [{ ...access, options: [{ ...access.options[0]!, id: "" }] }],
    ],
    [
      "unknown recommendation",
      [
        {
          ...access,
          recommendation: { optionId: "unknown", rationale: "Choose it" },
        },
      ],
    ],
    ["unknown evidence", [{ ...access, evidenceIds: ["unknown"] }]],
    [
      "duplicate edge",
      [access, { ...fields, prerequisites: [access.id, access.id] }],
    ],
    ["unknown edge", [fields]],
    ["self edge", [{ ...access, prerequisites: [access.id] }]],
    ["cycle", [{ ...access, prerequisites: [empty.id] }, fields, empty]],
    ["blocking on optional", [{ ...access, blocking: false }, fields]],
  ])("rejects %s", (_, questions) => {
    expectBlocked(
      openDiscoverySession(
        { ...discoveryIntake("idea"), questions },
        fixtureLimits,
      ),
      "invalid-intake",
    );
  });

  it("rejects malformed or stale actions without partial material mutation", () => {
    const session = open();
    const before = session.read(0);
    expectBlocked(
      session.dispatch(
        {
          type: "answer",
          expected: before.expected,
          questionId: access.id,
          answer: { kind: "text", text: "  " },
        },
        0,
      ),
      "invalid-command",
    );
    expectBlocked(
      session.dispatch(
        {
          type: "answer",
          expected: before.expected,
          questionId: access.id,
          answer: { kind: "option", optionId: "unknown" },
        },
        0,
      ),
      "invalid-command",
    );
    expectBlocked(
      send(session, { type: "defer", questionId: "unknown" }),
      "unavailable-question",
    );
    expectBlocked(
      session.dispatch({ type: "approve", expected: before.expected }, 0),
      "invalid-command",
    );
    expect(session.read(0)).toEqual(before);

    const after = recordOption(session, access.id, "owners");
    expectBlocked(
      session.dispatch(
        { type: "revisit", expected: before.expected, questionId: access.id },
        0,
      ),
      "stale-revision",
    );
    expect(session.read(0)).toEqual(after);
  });

  it("rejects executable or non-plain data without invoking getters", () => {
    const intake = discoveryIntake("idea");
    const getter = Object.defineProperty({ ...intake }, "request", {
      enumerable: true,
      get() {
        throw new Error("Getter must not run");
      },
    });
    expectBlocked(
      openDiscoverySession(getter, fixtureLimits),
      "invalid-intake",
    );
    expectBlocked(
      openDiscoverySession(
        { ...intake, questions: new Array(2) },
        fixtureLimits,
      ),
      "invalid-intake",
    );
    expectBlocked(
      openDiscoverySession(
        { ...intake, evidence: [], approvalRef: "untrusted" },
        fixtureLimits,
      ),
      "invalid-intake",
    );
  });
});

describe("Specification fixture boundary", () => {
  const issue = discoveryIntake("issue");
  const completeIssue = { ...issue, questions: [] };
  const completeDraft = {
    ...draftContent,
    criteria: draftContent.criteria.map((criterion) => ({
      ...criterion,
      decisionIds: [],
    })),
  };

  it("uses an exact trusted revision directly, without questions or rewrite", () => {
    const session = open(
      {
        ...completeIssue,
        origin: { kind: "issue", source: baseline.snapshot.source },
      },
      fixtureLimits,
      baseline,
    );
    expect(session.read(0)).toMatchObject({
      nextQuestion: null,
      review: "existing-baseline",
      baseline,
      draft: null,
      attemptsUsed: 0,
    });
    expectBlocked(
      send(session, { type: "begin-proposal", proposal: { kind: "draft" } }),
      "already-approved-review",
    );
  });

  it("sends complete unapproved input straight to draft review, including an idea without an issue ID", () => {
    for (const input of [
      completeIssue,
      { ...discoveryIntake("idea"), questions: [] },
    ]) {
      const session = open(input);
      expect(session.read(0)).toMatchObject({
        nextQuestion: null,
        baseline: null,
        review: "needs-draft",
      });
      expect(propose(session, completeDraft)).toMatchObject({
        nextQuestion: null,
        baseline: null,
        review: "content-review",
      });
    }
  });

  it("preserves and compares against the trusted baseline, not the newer source revision", () => {
    const input = structuredClone(completeIssue);
    const trusted = structuredClone(baseline);
    const session = open(input, fixtureLimits, trusted);
    const draft = structuredClone(completeDraft);
    const first = propose(session, draft);
    expect(first.review).toBe("content-review");
    expect(first.draft?.criterionChanges).toEqual({
      added: ["AC-4", "AC-5"],
      changed: ["AC-2", "AC-3"],
      retired: [],
      unchanged: ["AC-1"],
    });
    expect(first.draft?.scopeChanges.changed).toEqual(["export"]);
    Object.assign(input, { request: "Changed outside the session" });
    Object.assign(trusted.content, { title: "Untrusted caller mutation" });
    Object.assign(draft, { title: "Untrusted draft mutation" });
    Object.assign(first.draft?.content ?? {}, {
      title: "Untrusted view mutation",
    });
    expect(session.read(0).baseline).toEqual(baseline);
    expect(session.read(0).draft?.content).toEqual(completeDraft);
    const repeated = propose(session, completeDraft);
    expect(repeated.draft?.revision).toBe(first.draft?.revision);
  });

  it("explicitly retires a criterion when a legacy export option is out of scope", () => {
    const legacyCriterion = {
      id: "AC-6",
      scopeId: "export",
      requirementId: "legacy-tsv",
      statement: "Choosing the legacy TSV option starts a TSV download.",
    };
    const trusted = {
      ...baseline,
      snapshot: {
        ...baseline.snapshot,
        criterionIds: [...baseline.snapshot.criterionIds, legacyCriterion.id],
      },
      content: {
        ...baseline.content,
        criteria: [...baseline.content.criteria, legacyCriterion],
      },
    };
    const session = open(
      {
        ...completeIssue,
        request:
          "Remove the legacy TSV option and keep the existing CSV behavior.",
      },
      fixtureLimits,
      trusted,
    );
    const ready = propose(session, {
      ...baseline.content,
      exclusions: [
        ...baseline.content.exclusions,
        "Do not offer a legacy TSV download.",
      ],
      criteria: baseline.content.criteria.map((criterion) => ({
        ...criterion,
        evidenceIds: [],
        decisionIds: [],
      })),
    });
    expect(ready.draft?.criterionChanges).toEqual({
      added: [],
      changed: [],
      retired: ["AC-6"],
      unchanged: ["AC-1", "AC-2", "AC-3"],
    });
    expect(ready.baseline).toEqual(trusted);
  });

  it("keeps the previous draft inspectable but ineligible during a replacement and after rejection", () => {
    const session = open(completeIssue, fixtureLimits, baseline);
    const original = propose(session, completeDraft);
    const replacing = ok(session, {
      type: "begin-proposal",
      proposal: { kind: "draft" },
    });
    expect(replacing).toMatchObject({
      draft: original.draft,
      pending: { kind: "draft" },
      review: "incomplete",
      blockers: [{ code: "proposal-pending" }],
    });

    const content = { ...completeDraft, title: "Download a project summary" };
    const replaced = ok(session, { type: "submit-proposal", payload: content });
    expect(replaced).toMatchObject({
      draft: { content, basis: replacing.expected },
      pending: null,
      review: "content-review",
      blockers: [],
    });
    expect(replaced.draft?.revision).not.toBe(original.draft?.revision);

    const retry = ok(session, {
      type: "begin-proposal",
      proposal: { kind: "draft" },
    });
    const result = session.dispatch(
      {
        type: "submit-proposal",
        expected: retry.expected,
        payload: { ...content, title: " " },
      },
      0,
    );
    expectBlocked(result, "invalid-proposal");
    expect(session.read(0)).toMatchObject({
      draft: replaced.draft,
      pending: null,
      review: "incomplete",
      blockers: [{ code: "invalid-proposal" }],
      attemptsUsed: retry.attemptsUsed,
    });
  });

  it("cannot attach approval to an idea, another issue or mismatched content", () => {
    expectBlocked(
      openDiscoverySession(discoveryIntake("idea"), fixtureLimits, baseline),
      "invalid-baseline",
    );
    expectBlocked(
      openDiscoverySession(
        { ...issue, targetId: "another/project" },
        fixtureLimits,
        baseline,
      ),
      "invalid-baseline",
    );
    expectBlocked(
      openDiscoverySession(completeIssue, fixtureLimits, {
        ...baseline,
        content: { ...baseline.content, criteria: [] },
      }),
      "invalid-baseline",
    );
  });

  it("shows unresolved evidence without promoting it to an agreed criterion", () => {
    const input: DiscoveryIntake = {
      ...completeIssue,
      evidence: [
        ...issue.evidence,
        {
          id: "retention",
          kind: "missing-evidence",
          statement: "Retention behavior is not known.",
          blocking: true,
        },
        {
          id: "owners-conflict",
          kind: "conflict",
          statement: "Two sources disagree on export ownership.",
          blocking: true,
        },
      ],
    };
    const session = open(input);
    expect(session.read(0)).toMatchObject({
      nextQuestion: null,
      blockers: [{ code: "missing-material-evidence" }],
    });
    const content = {
      ...completeDraft,
      criteria: completeDraft.criteria.map((item) => ({
        ...item,
        evidenceIds: ["size-assumption"],
      })),
    };
    const result = propose(session, content);
    expect(result.review).toBe("incomplete");
    expect(result.draft?.provisionalCriterionIds).toEqual([
      "AC-1",
      "AC-2",
      "AC-3",
      "AC-4",
      "AC-5",
    ]);
    expect(
      result.evidence.filter((item) => item.blocking).map((item) => item.id),
    ).toEqual(["retention", "owners-conflict"]);
  });

  it("keeps an empty criteria draft in incomplete review", () => {
    expect(
      propose(open(completeIssue), { ...completeDraft, criteria: [] }),
    ).toMatchObject({
      review: "incomplete",
      blockers: [{ code: "missing-criteria" }],
    });
  });

  it.each([
    ["unknown decision", { decisionIds: ["unrecorded"] }],
    ["unknown evidence", { evidenceIds: ["unrecorded"] }],
    ["unknown scope", { scopeId: "unrecorded" }],
    ["changed identity", { requirementId: "different" }],
    ["previously retired ID", { id: "AC-0" }],
    ["duplicate ID", { id: "AC-2" }],
    ["forged approval", { approvalRef: "secret-placeholder" }],
  ])("rejects a draft with %s", (_, change) => {
    const session = open(completeIssue, fixtureLimits, baseline);
    ok(session, { type: "begin-proposal", proposal: { kind: "draft" } });
    const payload = {
      ...completeDraft,
      criteria: [
        { ...completeDraft.criteria[0]!, ...change },
        ...completeDraft.criteria.slice(1),
      ],
    };
    const result = send(session, { type: "submit-proposal", payload });
    expectBlocked(result, "invalid-proposal");
    expect(JSON.stringify(result)).not.toContain("secret-placeholder");
    expect(session.read(0)).toMatchObject({
      baseline,
      draft: null,
      pending: null,
      attemptsUsed: 1,
    });
  });

  it("does not recycle a draft-only ID after dropping that criterion", () => {
    const session = open(completeIssue);
    propose(session, completeDraft);
    propose(session, {
      ...completeDraft,
      criteria: completeDraft.criteria.slice(0, 2),
    });
    ok(session, { type: "begin-proposal", proposal: { kind: "draft" } });
    expectBlocked(
      send(session, {
        type: "submit-proposal",
        payload: {
          ...completeDraft,
          criteria: [{ ...completeDraft.criteria[0]!, id: "AC-4" }],
        },
      }),
      "invalid-proposal",
    );
    expect(session.read(0).draft?.content.criteria).toHaveLength(2);
  });

  it("rejects stale fixture responses after revised material inputs or a source mismatch", () => {
    const session = open(issue);
    const started = ok(session, {
      type: "begin-proposal",
      proposal: { kind: "draft" },
    });
    const response = {
      type: "submit-proposal",
      payload: draftContent,
      expected: started.expected,
    };
    const other = open({
      ...issue,
      origin: {
        kind: "issue",
        source: { ...baseline.snapshot.source, revision: "r3" },
      },
    });
    ok(other, { type: "begin-proposal", proposal: { kind: "draft" } });
    expectBlocked(other.dispatch(response, 0), "stale-revision");
    recordOption(session, access.id, "owners");
    expectBlocked(session.dispatch(response, 0), "stale-revision");
    expect(session.read(0)).toMatchObject({
      draft: null,
      pending: null,
      attemptsUsed: 1,
    });
  });

  it.each(["missing payload", "extra field", "accessor payload"] as const)(
    "terminates an identifiable current attempt with a malformed envelope: %s",
    (problem) => {
      const session = open(completeIssue, fixtureLimits, baseline);
      const original = propose(session, completeDraft);
      const started = ok(session, {
        type: "begin-proposal",
        proposal: { kind: "draft" },
      });
      const malformed = (expected: DiscoveryView["expected"]) => {
        const header = { type: "submit-proposal", expected };
        if (problem === "missing payload") return header;
        if (problem === "extra field") {
          return {
            ...header,
            payload: completeDraft,
            unexpected: "SYNTHETIC-PRIVATE",
          };
        }
        return Object.defineProperty(header, "payload", {
          enumerable: true,
          get() {
            throw new Error("The payload accessor must not run");
          },
        });
      };

      expectBlocked(
        session.dispatch(malformed(original.expected), 0),
        "stale-revision",
      );
      expect(session.read(0)).toEqual(started);

      const result = session.dispatch(malformed(started.expected), 0);
      expectBlocked(result, "invalid-proposal");
      expect(JSON.stringify(result)).not.toContain("SYNTHETIC-PRIVATE");
      const settled = session.read(0);
      expect(settled).toMatchObject({
        attemptsUsed: started.attemptsUsed,
        expected: { revision: started.expected.revision + 1 },
        baseline: original.baseline,
        decisions: original.decisions,
        draft: original.draft,
        pending: null,
        review: "incomplete",
        blockers: [{ code: "invalid-proposal" }],
      });

      const response = {
        type: "submit-proposal",
        payload: completeDraft,
      } as const;
      expectBlocked(
        session.dispatch({ ...response, expected: started.expected }, 0),
        "stale-revision",
      );
      expectBlocked(send(session, response), "no-proposal");
      expect(session.read(0)).toEqual(settled);
    },
  );

  it("cancels terminally and ignores late responses", () => {
    const session = open();
    const started = ok(session, {
      type: "begin-proposal",
      proposal: { kind: "draft" },
    });
    const cancelled = ok(session, { type: "cancel" });
    expect(cancelled).toMatchObject({
      review: "cancelled",
      nextQuestion: null,
      pending: null,
      draft: null,
    });
    expectBlocked(
      session.dispatch(
        {
          type: "submit-proposal",
          expected: started.expected,
          payload: draftContent,
        },
        0,
      ),
      "cancelled",
    );
    expect(session.read(0)).toEqual(cancelled);
  });
});

describe("Discovery bounds", () => {
  const intake = { ...discoveryIntake("idea"), questions: [] };

  it.each(Object.keys(discoveryLimitCeilings) as (keyof DiscoveryLimits)[])(
    "validates explicit caller bounds for %s",
    (key) => {
      expect(openDiscoverySession(intake, discoveryLimitCeilings).ok).toBe(
        true,
      );
      for (const invalid of [
        0,
        -1,
        1.5,
        Infinity,
        discoveryLimitCeilings[key] + 1,
      ]) {
        expectBlocked(
          openDiscoverySession(intake, {
            ...discoveryLimitCeilings,
            [key]: invalid,
          }),
          "invalid-limits",
        );
      }
    },
  );

  it("accepts exactly the question and option ceilings, rejecting overflow", () => {
    const limits = discoveryLimitCeilings;
    const questions = Array.from(
      { length: limits.maxQuestions },
      (_, index) => ({
        ...name,
        id: "q" + index,
      }),
    );
    const options = Array.from(
      { length: limits.maxOptionsPerQuestion },
      (_, index) => ({
        id: "opt" + index,
        label: "Option " + index,
        tradeoff: "Tradeoff " + index,
      }),
    );
    const question = {
      ...access,
      options,
      recommendation: { optionId: "opt0", rationale: "Use it." },
    };
    expect(openDiscoverySession({ ...intake, questions }, limits).ok).toBe(
      true,
    );
    expectBlocked(
      openDiscoverySession(
        { ...intake, questions: [...questions, question] },
        limits,
      ),
      "invalid-intake",
    );
    expect(
      openDiscoverySession({ ...intake, questions: [question] }, limits).ok,
    ).toBe(true);
    expectBlocked(
      openDiscoverySession(
        {
          ...intake,
          questions: [
            { ...question, options: [...options, access.options[0]] },
          ],
        },
        limits,
      ),
      "invalid-intake",
    );
  });

  it("measures UTF-8 text bytes inclusively with no truncation", () => {
    const request = "é".repeat(fixtureLimits.maxTextBytes / 2);
    expect(open({ ...intake, request }).read(0).request).toBe(request);
    expectBlocked(
      openDiscoverySession(
        { ...intake, request: request + "x" },
        fixtureLimits,
      ),
      "context-limit",
    );
  });

  it("meters aggregate JSON bytes at equality including all retained inputs", () => {
    const { schemaVersion, sessionId, targetId, origin, request, evidence } =
      intake;
    const exactBytes = Buffer.byteLength(
      JSON.stringify({
        intake: {
          schemaVersion,
          sessionId,
          targetId,
          origin,
          request,
          evidence,
        },
        baseline: null,
        decisions: [],
        draft: null,
        reservedIds: [],
      }),
    );
    expect(
      openDiscoverySession(intake, {
        ...fixtureLimits,
        maxContextBytes: exactBytes,
      }).ok,
    ).toBe(true);
    expectBlocked(
      openDiscoverySession(intake, {
        ...fixtureLimits,
        maxContextBytes: exactBytes - 1,
      }),
      "context-limit",
    );
  });

  it("rejects material input whose aggregate state would overflow atomically", () => {
    const { questions, ...normalizedIntake } = { ...intake, questions: [name] };
    const maxContextBytes = Buffer.byteLength(
      JSON.stringify({
        intake: normalizedIntake,
        baseline: null,
        decisions: [{ question: name, status: { kind: "unanswered" } }],
        draft: null,
        reservedIds: [],
      }),
    );
    const session = open(
      { ...normalizedIntake, questions },
      { ...fixtureLimits, maxContextBytes },
    );
    const before = session.read(0);
    expectBlocked(
      send(session, {
        type: "answer",
        questionId: name.id,
        answer: { kind: "text", text: "summary.csv" },
      }),
      "context-limit",
    );
    expect(session.read(0)).toEqual(before);
  });

  it("consumes exactly one attempt for a malformed or oversized response without retry", () => {
    const session = open(intake, { ...fixtureLimits, maxProposalAttempts: 2 });
    for (const payload of [
      new Date(0),
      { body: "SYNTHETIC-PRIVATE".repeat(90) },
    ]) {
      const started = ok(session, {
        type: "begin-proposal",
        proposal: { kind: "draft" },
      });
      const command = {
        type: "submit-proposal",
        expected: started.expected,
        payload,
      };
      const failed = session.dispatch(command, 0);
      expectBlocked(
        failed,
        payload instanceof Date ? "invalid-proposal" : "context-limit",
      );
      expect(JSON.stringify(failed)).not.toContain("SYNTHETIC-PRIVATE");
      expect(session.read(0)).toMatchObject({
        pending: null,
        draft: null,
        attemptsUsed: started.attemptsUsed,
      });
      expectBlocked(session.dispatch(command, 0), "stale-revision");
    }
    expectBlocked(
      send(session, { type: "begin-proposal", proposal: { kind: "draft" } }),
      "attempt-limit",
    );
    expect(session.read(0).attemptsUsed).toBe(2);
  });

  it("supports a valid response on the final allowed attempt at exact elapsed limit", () => {
    const session = open(intake, { ...fixtureLimits, maxProposalAttempts: 1 });
    ok(session, { type: "begin-proposal", proposal: { kind: "draft" } });
    const ready = ok(
      session,
      {
        type: "submit-proposal",
        payload: {
          ...draftContent,
          criteria: draftContent.criteria.map((item) => ({
            ...item,
            decisionIds: [],
          })),
        },
      },
      fixtureLimits.maxDurationMs,
    );
    expect(ready.review).toBe("content-review");
    expect(session.read(fixtureLimits.maxDurationMs + 1).review).toBe(
      "incomplete",
    );
    expectBlocked(
      session.dispatch(
        { type: "cancel", expected: ready.expected },
        fixtureLimits.maxDurationMs,
      ),
      "invalid-time",
    );
    expect(
      ok(session, { type: "cancel" }, fixtureLimits.maxDurationMs + 1).review,
    ).toBe("cancelled");
  });

  it("does not apply a response beyond the clock bound", () => {
    const session = open(intake);
    const start = ok(session, {
      type: "begin-proposal",
      proposal: { kind: "draft" },
    });
    expectBlocked(
      session.dispatch(
        {
          type: "submit-proposal",
          expected: start.expected,
          payload: draftContent,
        },
        fixtureLimits.maxDurationMs + 1,
      ),
      "time-limit",
    );
    expect(session.read(fixtureLimits.maxDurationMs + 1)).toMatchObject({
      draft: null,
      pending: null,
      blockers: [{ code: "time-limit" }],
    });
  });
});

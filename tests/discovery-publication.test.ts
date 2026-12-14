import { describe, expect, it, vi } from "vitest";
import {
  createSyntheticIssueFixture,
  openSyntheticPublication,
  planAuto,
  validateSyntheticPlan,
} from "../src/index.js";
import type {
  DiscoveryCommand,
  DiscoveryIntake,
  DiscoverySession,
  DraftContent,
  SyntheticIssue,
  SyntheticIssueContent,
  SyntheticReviewBasis,
} from "../src/index.js";
import { isWorkItem } from "../src/domain/validate-plan.js";
import { autoStory } from "./fixtures/auto-planner.js";
import {
  baseline,
  discoveryIntake,
  fixtureLimits,
  name,
} from "./fixtures/discovery.js";
import { leanStory } from "./fixtures/synthetic-plan.js";

const content: DraftContent = {
  title: "Download project summary",
  outcome: "Members can save the summary.",
  scope: [{ id: "export", statement: "Export the summary." }],
  exclusions: ["Attachments are out of scope."],
  criteria: [
    {
      id: "AC-1",
      scopeId: "export",
      requirementId: "format",
      statement: "Download returns CSV.",
      evidenceIds: ["existing"],
      decisionIds: [],
    },
  ],
};

const expectedIssue: SyntheticIssueContent = {
  title: "Download project summary",
  body: `{
  "outcome": "Members can save the summary.",
  "scope": [
    {
      "id": "export",
      "statement": "Export the summary."
    }
  ],
  "exclusions": [
    "Attachments are out of scope."
  ],
  "criteria": [
    {
      "id": "AC-1",
      "scopeId": "export",
      "requirementId": "format",
      "statement": "Download returns CSV."
    }
  ]
}`,
  scopeIds: ["export"],
  criterionIds: ["AC-1"],
};

const oldIssue: SyntheticIssue = {
  title: "Project export",
  body: `{
  "outcome": "Project owners can save a copy.",
  "scope": [
    {
      "id": "export",
      "statement": "Export the project summary."
    }
  ],
  "exclusions": [
    "Do not export attachments."
  ],
  "criteria": [
    {
      "id": "AC-1",
      "scopeId": "export",
      "requirementId": "format",
      "statement": "Downloading a summary returns CSV."
    },
    {
      "id": "AC-2",
      "scopeId": "export",
      "requirementId": "access",
      "statement": "Owners can download a summary."
    },
    {
      "id": "AC-3",
      "scopeId": "export",
      "requirementId": "empty",
      "statement": "An empty project exports a placeholder row."
    }
  ]
}`,
  scopeIds: ["export"],
  criterionIds: ["AC-1", "AC-2", "AC-3"],
  targetId: "example/product",
  source: { system: "fixture", id: "42", revision: "r1" },
};

function setup(
  kind: "idea" | "issue" | "baseline" = "idea",
  overrides: Partial<DiscoveryIntake> = {},
) {
  const intake: DiscoveryIntake = {
    ...discoveryIntake(kind === "idea" ? "idea" : "issue"),
    questions: [],
    ...(kind === "baseline"
      ? { origin: { kind: "issue", source: oldIssue.source } }
      : {}),
    ...overrides,
  };
  const { targetId, origin, request, evidence } = intake;
  const basis: SyntheticReviewBasis = { targetId, origin, request, evidence };
  const seed =
    kind === "issue"
      ? { ...oldIssue, source: { ...oldIssue.source, revision: "r2" } }
      : oldIssue;
  const fixture = createSyntheticIssueFixture(
    basis,
    kind === "idea" ? null : seed,
  );
  const fixtureWrite = fixture.adapter.write;
  const write = vi.spyOn(fixture.adapter, "write");
  const readIssue = vi.spyOn(fixture.adapter, "readIssue");
  const readBasis = vi.spyOn(fixture.adapter, "readBasis");
  const opened = openSyntheticPublication(
    intake,
    fixtureLimits,
    fixture.adapter,
    kind === "idea" ? null : baseline,
  );
  if (!opened.ok) throw new Error(opened.blocker.code);
  return {
    ...opened,
    fixture,
    basis,
    write,
    fixtureWrite,
    readIssue,
    readBasis,
  };
}

type Command<C = DiscoveryCommand> = C extends DiscoveryCommand
  ? Omit<C, "expected">
  : never;

function send(session: DiscoverySession, command: Command) {
  return session.dispatch(
    { ...command, expected: session.read(0).expected },
    0,
  );
}

function propose(session: DiscoverySession, draft = content) {
  expect(
    send(session, { type: "begin-proposal", proposal: { kind: "draft" } }).ok,
  ).toBe(true);
  expect(send(session, { type: "submit-proposal", payload: draft }).ok).toBe(
    true,
  );
}

function ok<T>(
  result:
    | { readonly ok: true; readonly value: T }
    | { readonly ok: false; readonly blocker: { readonly code: string } },
) {
  if (!result.ok) throw new Error(result.blocker.code);
  return result.value;
}

function blocked(result: unknown, code: string) {
  expect(result).toMatchObject({
    ok: false,
    blocker: { code, nextAction: expect.any(String) },
  });
  expect(result).not.toHaveProperty("value");
}

function approvedDraft(kind: "idea" | "issue" = "idea") {
  const owner = setup(kind);
  propose(owner.session);
  const preview = ok(owner.review.prepareReview(0));
  const approval = ok(owner.review.approveContent(preview, 0));
  const authorization = ok(
    owner.review.authorizePublication(preview, approval, 0),
  );
  return { ...owner, preview, approval, authorization };
}

describe("exact synthetic discovery publication", () => {
  it.each([
    { kind: "idea", operation: "create", id: "created-1" },
    { kind: "issue", operation: "update", id: "42" },
  ] as const)(
    "publishes exact $operation bytes and verifies independent read-back",
    ({ kind, operation, id }) => {
      const { session, review, fixture, basis, write, readIssue } = setup(kind);
      expect(session.read(0).nextQuestion).toBeNull();
      const originalBaseline = structuredClone(session.read(0).baseline);
      propose(session);
      const preview = ok(review.prepareReview(0));
      expect(preview).toMatchObject({
        simulation: true,
        operation,
        expected: {
          sessionId: "simulation-" + kind,
          targetId: "example/product",
          origin: basis.origin,
        },
        basis,
        issue: expectedIssue,
        decisions: [],
        scopeChanges:
          kind === "idea" ? { added: ["export"] } : { changed: ["export"] },
        criterionChanges:
          kind === "idea"
            ? { added: ["AC-1"], retired: [] }
            : { changed: ["AC-1"], retired: ["AC-2", "AC-3"] },
      });
      if (kind === "idea") {
        expect(preview.expected.origin).toEqual({
          kind: "idea",
          request: { id: "summary-export", version: "v1" },
        });
        expect(fixture.adapter.readIssue("example/product", id)).toBeNull();
        readIssue.mockClear();
      }
      const approval = ok(review.approveContent(preview, 0));
      blocked(
        review.publish(preview, approval, 0),
        "publication-authorization-required",
      );
      expect(write).not.toHaveBeenCalled();
      expect(readIssue).not.toHaveBeenCalled();
      const authorization = ok(
        review.authorizePublication(preview, approval, 0),
      );
      expect(write).not.toHaveBeenCalled();

      const result = ok(review.publish(preview, authorization, 0));
      expect(result).toEqual({
        simulation: true,
        workItem: {
          source: { system: "fixture", id, revision: "fixture-r1" },
          targetId: "example/product",
          scopeIds: ["export"],
          criterionIds: ["AC-1"],
          approvalRef: expect.stringMatching(/^fixture:[0-9a-f]{64}$/u),
        },
      });
      expect(isWorkItem(result.workItem)).toBe(true);
      expect(write).toHaveBeenCalledExactlyOnceWith({
        operation,
        basis,
        issue: expectedIssue,
      });
      expect(readIssue).toHaveBeenCalledExactlyOnceWith("example/product", id);
      expect(readIssue.mock.results[0]?.value).toEqual({
        ...expectedIssue,
        source: result.workItem.source,
        targetId: "example/product",
      });
      expect(write.mock.invocationCallOrder[0]!).toBeLessThan(
        readIssue.mock.invocationCallOrder[0]!,
      );
      expect(session.read(0).baseline).toEqual(originalBaseline);
      blocked(review.publish(preview, authorization, 0), "already-published");
      expect(write).toHaveBeenCalledTimes(1);
    },
  );

  it("uses the existing exact approved snapshot without an approval or a write", () => {
    const { session, review, write, readIssue } = setup("baseline");
    const preview = ok(review.prepareReview(0));
    expect(preview).toMatchObject({
      simulation: true,
      operation: "verify",
      draft: null,
      scopeChanges: { unchanged: ["export"] },
      criterionChanges: { unchanged: ["AC-1", "AC-2", "AC-3"] },
    });
    expect(session.read(0).attemptsUsed).toBe(0);
    blocked(review.approveContent(preview, 0), "wrong-operation");
    blocked(review.authorizePublication(preview, null, 0), "wrong-operation");
    blocked(review.publish(preview, null, 0), "wrong-operation");
    expect(ok(review.verifyBaseline(preview, 0))).toEqual({
      simulation: true,
      workItem: baseline.snapshot,
    });
    expect(readIssue).toHaveBeenCalledExactlyOnceWith("example/product", "42");
    expect(write).not.toHaveBeenCalled();
  });

  it("does not reuse a baseline if the issue has drifted", () => {
    const { review, fixture, write, readIssue, session } = setup("baseline");
    const preview = ok(review.prepareReview(0));
    readIssue.mockReturnValueOnce({
      ...oldIssue,
      body: "altered without revision",
    });
    blocked(review.verifyBaseline(preview, 0), "baseline-mismatch");
    fixture.editIssue({ ...oldIssue, title: "External edit" });
    blocked(review.verifyBaseline(preview, 0), "source-changed");
    expect(session.read(0).baseline).toEqual(baseline);
    expect(write).not.toHaveBeenCalled();
  });

  it("never infers approval from an answer, label, stage or forged record", () => {
    const { review, session, write } = setup("idea", {
      request: "Readiness label: approved",
      questions: [name],
    });
    expect(
      send(session, {
        type: "answer",
        questionId: name.id,
        answer: { kind: "text", text: "approved" },
      }).ok,
    ).toBe(true);
    propose(session);
    const preview = ok(review.prepareReview(0));
    expect(preview.decisions[0]?.status).toEqual({
      kind: "answered",
      answer: { kind: "text", text: "approved" },
    });
    blocked(
      review.authorizePublication(preview, "approved", 0),
      "content-approval-required",
    );
    const approval = ok(review.approveContent(preview, 0));
    blocked(
      review.authorizePublication(preview, { ...approval }, 0),
      "content-approval-required",
    );
    const authorization = ok(review.authorizePublication(preview, approval, 0));
    blocked(
      review.authorizePublication(preview, approval, 0),
      "already-recorded",
    );
    blocked(
      review.publish(preview, { ...authorization }, 0),
      "publication-authorization-required",
    );
    expect(write).not.toHaveBeenCalled();
  });

  it("binds authority to the one frozen record, not a detached view, its copy or another owner", () => {
    const owner = approvedDraft();
    const sameIntake = approvedDraft();
    const update = approvedDraft("issue");
    const detached = owner.session.read(0);
    expect(Reflect.set(detached.draft!.content, "title", "Altered title")).toBe(
      true,
    );
    blocked(owner.review.approveContent(detached, 0), "preview-mismatch");
    blocked(
      owner.review.approveContent(structuredClone(owner.preview), 0),
      "preview-mismatch",
    );
    blocked(
      owner.review.approveContent({ ...owner.preview, operation: "update" }, 0),
      "preview-mismatch",
    );
    expect(Reflect.set(owner.preview.issue, "body", "Altered body")).toBe(
      false,
    );
    expect(Reflect.set(owner.preview.basis, "targetId", "example/other")).toBe(
      false,
    );
    expect(Reflect.set(owner.preview.issue.scopeIds, "0", "changed")).toBe(
      false,
    );
    expect(
      Reflect.set(
        owner.preview.draft!.content.criteria[0]!,
        "statement",
        "changed",
      ),
    ).toBe(false);
    blocked(
      sameIntake.review.publish(sameIntake.preview, owner.authorization, 0),
      "publication-authorization-required",
    );
    blocked(
      update.review.publish(update.preview, owner.authorization, 0),
      "publication-authorization-required",
    );
    expect(sameIntake.write).not.toHaveBeenCalled();
    expect(update.write).not.toHaveBeenCalled();
    expect(ok(owner.review.prepareReview(0))).toBe(owner.preview);
    expect(owner.write).not.toHaveBeenCalled();
  });

  it("blocks pending and rejected replacements, then requires fresh approval for changed bytes", () => {
    const { session, review, preview, approval, authorization, write } =
      approvedDraft();
    expect(
      send(session, { type: "begin-proposal", proposal: { kind: "draft" } }).ok,
    ).toBe(true);
    blocked(review.publish(preview, authorization, 0), "proposal-pending");
    blocked(
      send(session, {
        type: "submit-proposal",
        payload: { ...content, title: "" },
      }),
      "invalid-proposal",
    );
    blocked(review.publish(preview, authorization, 0), "invalid-proposal");
    expect(session.read(0).draft?.content.title).toBe(content.title);
    propose(session, { ...content, title: "New reviewed title" });
    const replacement = ok(review.prepareReview(0));
    expect(replacement.issue.title).toBe("New reviewed title");
    blocked(review.publish(preview, authorization, 0), "preview-mismatch");
    blocked(
      review.authorizePublication(replacement, approval, 0),
      "content-approval-required",
    );
    blocked(
      review.publish(replacement, authorization, 0),
      "publication-authorization-required",
    );
    expect(write).not.toHaveBeenCalled();
  });

  it("rejects incomplete, deferred and provisional drafts", () => {
    const { session, review, write } = setup("idea", { questions: [name] });
    propose(session, { ...content, criteria: [] });
    blocked(review.prepareReview(0), "unresolved-decision");
    expect(send(session, { type: "defer", questionId: name.id }).ok).toBe(true);
    blocked(review.prepareReview(0), "deferred-decision");
    expect(
      send(session, {
        type: "answer",
        questionId: name.id,
        answer: { kind: "text", text: "summary.csv" },
      }).ok,
    ).toBe(true);
    propose(session, { ...content, criteria: [] });
    blocked(review.prepareReview(0), "missing-criteria");
    propose(session, {
      ...content,
      criteria: [{ ...content.criteria[0]!, evidenceIds: ["size-assumption"] }],
    });
    blocked(review.prepareReview(0), "provisional-criterion");
    expect(write).not.toHaveBeenCalled();
  });

  it("withdraws approval when a material decision changes", () => {
    const { session, review, write } = setup("idea", { questions: [name] });
    const answer = (text: string) =>
      send(session, {
        type: "answer",
        questionId: name.id,
        answer: { kind: "text", text },
      });
    expect(answer("summary.csv").ok).toBe(true);
    propose(session);
    const preview = ok(review.prepareReview(0));
    const approval = ok(review.approveContent(preview, 0));
    const authorization = ok(review.authorizePublication(preview, approval, 0));
    expect(answer("project.csv").ok).toBe(true);
    expect(session.read(0).draft).toBeNull();
    blocked(review.publish(preview, authorization, 0), "review-unavailable");
    expect(write).not.toHaveBeenCalled();
  });

  it("rejects cancelled or expired session authority", () => {
    const cancelled = approvedDraft();
    expect(send(cancelled.session, { type: "cancel" }).ok).toBe(true);
    blocked(
      cancelled.review.publish(cancelled.preview, cancelled.authorization, 0),
      "cancelled",
    );
    expect(cancelled.write).not.toHaveBeenCalled();
    const expired = approvedDraft();
    blocked(
      expired.review.publish(
        expired.preview,
        expired.authorization,
        fixtureLimits.maxDurationMs + 1,
      ),
      "time-limit",
    );
    blocked(
      expired.review.publish(expired.preview, expired.authorization, 0),
      "invalid-time",
    );
    expect(expired.write).not.toHaveBeenCalled();
  });

  it.each(["target", "idea revision", "evidence"] as const)(
    "invalidates approval on changed %s before writing",
    (change) => {
      const { fixture, basis, review, preview, authorization, write } =
        approvedDraft();
      const next: SyntheticReviewBasis =
        change === "target"
          ? { ...basis, targetId: "example/other" }
          : change === "idea revision"
            ? {
                ...basis,
                origin: {
                  kind: "idea",
                  request: { id: "summary-export", version: "v2" },
                },
              }
            : {
                ...basis,
                evidence: basis.evidence.map((item) =>
                  item.id === "existing"
                    ? {
                        ...item,
                        reference: { id: "summary-fixture", version: "v2" },
                      }
                    : item,
                ),
              };
      fixture.replaceBasis(next);
      blocked(review.publish(preview, authorization, 0), "source-changed");
      fixture.replaceBasis(basis);
      blocked(review.prepareReview(0), "source-changed");
      expect(write).not.toHaveBeenCalled();
    },
  );

  it("checks authoritative input before recording either synthetic approval", () => {
    const { session, fixture, basis, review, write, readBasis } = setup();
    propose(session);
    const preview = ok(review.prepareReview(0));
    readBasis.mockReturnValueOnce(null);
    blocked(review.approveContent(preview, 0), "source-unavailable");
    const approval = ok(review.approveContent(preview, 0));
    fixture.replaceBasis({ ...basis, request: "different governing request" });
    blocked(
      review.authorizePublication(preview, approval, 0),
      "source-changed",
    );
    expect(write).not.toHaveBeenCalled();
  });

  it("blocks a stale underlying issue before the update", () => {
    const { fixture, review, preview, authorization, write } =
      approvedDraft("issue");
    fixture.editIssue({ ...oldIssue, body: "External edit" });
    blocked(review.publish(preview, authorization, 0), "source-changed");
    expect(write).not.toHaveBeenCalled();
  });

  it("refuses to overwrite an edit between preflight and the conditional write", () => {
    const {
      fixture,
      session,
      review,
      preview,
      authorization,
      write,
      fixtureWrite,
      readIssue,
    } = approvedDraft("issue");
    write.mockImplementationOnce((request) => {
      fixture.editIssue({ ...oldIssue, body: "Concurrent edit" });
      return fixtureWrite(request);
    });
    blocked(review.publish(preview, authorization, 0), "write-conflict");
    expect(write).toHaveBeenCalledTimes(1);
    expect(readIssue).not.toHaveBeenCalled();
    expect(fixture.adapter.readIssue("example/product", "42")).toMatchObject({
      body: "Concurrent edit",
      source: { revision: "fixture-r1" },
    });
    expect(session.read(0).baseline).toEqual(baseline);
    blocked(review.publish(preview, authorization, 0), "write-conflict");
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("does not create an issue if governing inputs change inside the write boundary", () => {
    const {
      fixture,
      basis,
      review,
      preview,
      authorization,
      write,
      fixtureWrite,
      readIssue,
    } = approvedDraft();
    write.mockImplementationOnce((request) => {
      fixture.replaceBasis({ ...basis, request: "New governing request" });
      return fixtureWrite(request);
    });
    blocked(review.publish(preview, authorization, 0), "write-conflict");
    expect(write).toHaveBeenCalledTimes(1);
    expect(readIssue).not.toHaveBeenCalled();
    expect(
      fixture.adapter.readIssue("example/product", "created-1"),
    ).toBeNull();
  });

  it.each([
    ["missing", null],
    ["ambiguous", [oldIssue, oldIssue]],
    ["target", { targetId: "example/wrong" }],
    [
      "issue identity",
      { source: { system: "fixture", id: "wrong", revision: "fixture-r1" } },
    ],
    [
      "revision",
      { source: { system: "fixture", id: "created-1", revision: "wrong" } },
    ],
    ["title", { title: "wrong" }],
    ["body", { body: expectedIssue.body + "\n" }],
    ["scope", { scopeIds: ["wrong"] }],
    ["criteria", { criterionIds: ["AC-2"] }],
  ] as const)("blocks a %s read-back without replay", (_name, change) => {
    const { review, preview, authorization, write, readIssue } =
      approvedDraft();
    readIssue.mockReturnValueOnce(
      change === null || Array.isArray(change)
        ? change
        : {
            ...expectedIssue,
            targetId: "example/product",
            source: {
              system: "fixture",
              id: "created-1",
              revision: "fixture-r1",
            },
            ...change,
          },
    );
    blocked(
      review.publish(preview, authorization, 0),
      "reconciliation-required",
    );
    blocked(
      review.publish(preview, authorization, 0),
      "reconciliation-required",
    );
    expect(readIssue).toHaveBeenCalledExactlyOnceWith(
      "example/product",
      "created-1",
    );
    expect(write).toHaveBeenCalledTimes(1);
  });

  it.each(["idea", "issue"] as const)(
    "stops for human reconciliation after an uncertain %s write that committed",
    (kind) => {
      const {
        review,
        preview,
        approval,
        authorization,
        write,
        fixtureWrite,
        readIssue,
        fixture,
      } = approvedDraft(kind);
      write.mockImplementationOnce((request) => {
        fixtureWrite(request);
        return { status: "unknown" };
      });
      blocked(
        review.publish(preview, authorization, 0),
        "reconciliation-required",
      );
      blocked(review.prepareReview(0), "reconciliation-required");
      blocked(
        review.authorizePublication(preview, approval, 0),
        "reconciliation-required",
      );
      blocked(
        review.publish(preview, authorization, 0),
        "reconciliation-required",
      );
      expect(write).toHaveBeenCalledTimes(1);
      expect(readIssue).not.toHaveBeenCalled();
      const id = kind === "idea" ? "created-1" : "42";
      expect(fixture.adapter.readIssue("example/product", id)).toMatchObject(
        expectedIssue,
      );
    },
  );

  it.each([
    ["idea", { status: "written", targetId: "example/product" }],
    [
      "issue",
      {
        status: "written",
        targetId: "example/product",
        source: { system: "fixture", id: "9", revision: "fixture-r1" },
      },
    ],
    [
      "issue",
      {
        status: "written",
        targetId: "example/other",
        source: { system: "fixture", id: "42", revision: "fixture-r1" },
      },
    ],
    [
      "issue",
      {
        status: "written",
        targetId: "example/product",
        source: { system: "fixture", id: "42", revision: "r2" },
      },
    ],
  ] as const)(
    "rejects an invalid %s receipt before looking up any issue",
    (kind, receipt) => {
      const { review, preview, authorization, write, readIssue } =
        approvedDraft(kind);
      write.mockReturnValueOnce(receipt);
      blocked(
        review.publish(preview, authorization, 0),
        "reconciliation-required",
      );
      expect(readIssue).not.toHaveBeenCalled();
      expect(write).toHaveBeenCalledTimes(1);
    },
  );

  it("does not leak a writer exception or retry", () => {
    const { review, preview, authorization, write, readIssue } =
      approvedDraft();
    write.mockImplementationOnce(() => {
      throw new Error("private fixture text");
    });
    const outcome = review.publish(preview, authorization, 0);
    blocked(outcome, "reconciliation-required");
    expect(JSON.stringify(outcome)).not.toContain("private fixture text");
    blocked(
      review.publish(preview, authorization, 0),
      "reconciliation-required",
    );
    expect(write).toHaveBeenCalledTimes(1);
    expect(readIssue).not.toHaveBeenCalled();
  });

  it("hands off a snapshot, not trusted assessment or plan authorization", () => {
    const { review, preview, authorization } = approvedDraft();
    const { workItem } = ok(review.publish(preview, authorization, 0));
    const {
      request,
      routing,
      policy,
      authorization: planAuthorization,
    } = autoStory();
    const proposed = { ...request, workItem };
    expect(planAuto(proposed, workItem, routing, policy, null)).toMatchObject({
      status: "blocked",
      code: "missing-approval",
    });
    const separateAuthorization = { ...planAuthorization, workItem };
    expect(
      planAuto(proposed, workItem, routing, policy, separateAuthorization),
    ).toMatchObject({
      status: "blocked",
      code: "invalid-assessment",
    });
    expect(
      validateSyntheticPlan({ ...leanStory().plan, workItem }, policy, null),
    ).toMatchObject({
      valid: false,
      code: "missing-approval",
    });
  });
});

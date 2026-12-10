import { describe, expect, it } from "vitest";
import { validateSyntheticPlan } from "../src/index.js";
import { higherRiskStory, leanStory } from "./fixtures/synthetic-plan.js";

const { plan, policy, authorization, builder, reviewer } = leanStory();
const validate = (value: unknown) =>
  validateSyntheticPlan(value, policy, authorization);
const withBuilder = (value: unknown) => ({
  ...plan,
  assignments: [value, reviewer],
});
const withReviewer = (value: unknown) => ({
  ...plan,
  assignments: [builder, value],
});

describe("synthetic plan boundary", () => {
  it("validates the lean plan after a JSON round trip without returning an execution grant or mutating it", () => {
    const serialized = JSON.stringify(plan);
    const decoded: unknown = JSON.parse(serialized);
    expect(validate(decoded)).toEqual({ valid: true });
    expect(validate(decoded)).toEqual({ valid: true });
    expect(JSON.stringify(decoded)).toBe(serialized);
  });

  it.each(
    [
      null,
      [],
      { ...plan, schemaVersion: 2 },
      { ...plan, risk: "low", approved: true, reviewRequired: false },
      { ...plan, assignments: [] },
      { ...plan, assignments: new Array(2) },
      { ...plan, effectiveRationale: "   " },
      { ...plan, effectiveRationale: "a".repeat(1025) },
      { ...plan, workItem: { ...plan.workItem, approvalRef: "" } },
      { ...plan, workItem: { ...plan.workItem, source: { id: "story-1" } } },
      { ...plan, workItem: { ...plan.workItem, scopeIds: [] } },
      {
        ...plan,
        workItem: { ...plan.workItem, criterionIds: ["behavior", "behavior"] },
      },
      withBuilder({ ...builder, id: "invalid identifier" }),
      withBuilder({ ...builder, sessionId: "session\n" }),
      withBuilder({ ...builder, responsibilities: [] }),
      withBuilder({ ...builder, effort: "provider-specific-option" }),
      withBuilder({
        ...builder,
        skills: [{ ...builder.skills[0], grant: "publish" }],
      }),
      withBuilder({
        ...builder,
        skills: [...builder.skills, ...builder.skills],
      }),
      withBuilder({ ...builder, permissions: [null] }),
      withBuilder({
        ...builder,
        permissions: [...builder.permissions, ...builder.permissions],
      }),
      withReviewer({ ...reviewer, dependsOn: [builder.id, builder.id] }),
    ].map((value) => ({ value })),
  )("rejects malformed or self-declared authority data ($#)", ({ value }) => {
    expect(validate(value)).toMatchObject({
      valid: false,
      code: "malformed-plan",
    });
  });

  it("rejects inherited fields and accessors without invoking them", () => {
    const workItem = Object.create(plan.workItem) as unknown;
    const assignments = [...plan.assignments];
    Object.defineProperty(assignments, "0", {
      get() {
        throw new Error("must not be called");
      },
    });
    expect(validate({ ...plan, workItem })).toMatchObject({ path: "workItem" });
    expect(validate({ ...plan, assignments })).toMatchObject({
      path: "assignments",
    });
  });

  it("does not echo untrusted values in diagnostics", () => {
    const value = withReviewer({ ...reviewer, dependsOn: ["untrusted-value"] });
    expect(validate(value)).toEqual({
      valid: false,
      code: "invalid-dependency",
      path: "assignments[1].dependsOn",
    });
  });
});

describe("authorization and limits", () => {
  it("does not treat a matching-looking approval reference as approval", () => {
    expect(validateSyntheticPlan(plan, policy, null)).toMatchObject({
      code: "missing-approval",
    });
  });

  it.each([
    { targetId: "otherwise-valid-target" },
    { approvalRef: "different-approval" },
    { source: { ...plan.workItem.source, revision: "r1" } },
    { source: { ...plan.workItem.source, system: "other-backlog" } },
    { source: { ...plan.workItem.source, id: "other-item" } },
    { scopeIds: ["feature", "notes", "elsewhere"] },
    { scopeIds: ["feature"] },
    { criterionIds: ["behavior"] },
  ])("binds approval to the exact work-item snapshot (%j)", (change) => {
    expect(
      validate({ ...plan, workItem: { ...plan.workItem, ...change } }),
    ).toMatchObject({
      code: "approval-mismatch",
    });
  });

  it("compares scope and criteria as sets, not by list order", () => {
    const workItem = {
      ...plan.workItem,
      scopeIds: ["notes", "feature"],
      criterionIds: ["maintainability", "behavior"],
    };
    expect(validate({ ...plan, workItem })).toEqual({ valid: true });
  });

  it.each([
    0,
    -1,
    0.5,
    NaN,
    Infinity,
    -Infinity,
    Number.MAX_SAFE_INTEGER + 1,
    "2",
  ])(
    "rejects nonpositive, nonfinite, unsafe or nonnumeric bounds (%s)",
    (value) => {
      expect(
        validate({
          ...plan,
          requestedLimits: {
            ...plan.requestedLimits,
            maxAttemptsPerAssignment: value,
          },
        }),
      ).toMatchObject({ code: "malformed-plan", path: "requestedLimits" });
      expect(
        validate({
          ...plan,
          effectiveLimits: { ...plan.effectiveLimits, maxDurationMs: value },
        }),
      ).toMatchObject({ code: "malformed-plan", path: "effectiveLimits" });
      expect(
        validate({
          ...plan,
          requestedLimits: {
            ...plan.requestedLimits,
            tokenLimit: { maxTokens: value, enforcement: "advisory" },
          },
        }),
      ).toMatchObject({ code: "malformed-plan", path: "requestedLimits" });
    },
  );

  it("does not let the effective plan exceed either the request or the trusted ceiling", () => {
    const biggerRequest = { ...plan.requestedLimits, maxDurationMs: 60_000 };
    expect(
      validate({
        ...plan,
        requestedLimits: biggerRequest,
        effectiveLimits: { ...plan.effectiveLimits, maxDurationMs: 40_000 },
      }),
    ).toMatchObject({ code: "limits-exceeded" });
    expect(
      validate({
        ...plan,
        requestedLimits: { ...plan.requestedLimits, maxConcurrency: 1 },
        effectiveLimits: { ...plan.effectiveLimits, maxConcurrency: 2 },
      }),
    ).toMatchObject({ code: "limits-exceeded" });
    expect(
      validateSyntheticPlan(plan, policy, {
        ...authorization,
        maxLimits: { ...authorization.maxLimits, maxConcurrency: Infinity },
      }),
    ).toMatchObject({ code: "limits-exceeded" });
  });

  it("permits no token intent, but rejects an unenforceable required cap", () => {
    expect(
      validate({ ...plan, requestedLimits: plan.effectiveLimits }),
    ).toEqual({ valid: true });
    expect(
      validate({
        ...plan,
        requestedLimits: {
          ...plan.requestedLimits,
          tokenLimit: { maxTokens: 100, enforcement: "required" },
        },
      }),
    ).toMatchObject({ code: "token-limit-not-enforceable" });
  });
});

describe("references, permissions and coverage", () => {
  it.each([
    [{ ...reviewer, id: builder.id }, "duplicate-assignment"],
    [{ ...reviewer, sessionId: builder.sessionId }, "shared-session"],
    [
      { ...reviewer, requiredCapabilities: ["unavailable"] },
      "unsupported-capability",
    ],
    [
      { ...reviewer, context: [{ id: "engineering-standards", version: "1" }] },
      "unknown-context",
    ],
    [
      { ...reviewer, context: [{ id: "unrelated-context", version: "1" }] },
      "unauthorized-context",
    ],
    [
      { ...reviewer, skills: [{ id: "inspect-change", version: "2" }] },
      "unknown-or-irrelevant-skill",
    ],
    [{ ...reviewer, skills: builder.skills }, "unknown-or-irrelevant-skill"],
    [
      {
        ...reviewer,
        permissions: [{ scopeId: "feature", permissionId: "execute" }],
      },
      "unauthorized-permission",
    ],
    [
      { ...reviewer, permissions: builder.permissions },
      "unauthorized-permission",
    ],
    [
      {
        ...reviewer,
        responsibilities: [
          ...reviewer.responsibilities,
          ...reviewer.responsibilities,
        ],
      },
      "duplicate-responsibility",
    ],
    [
      {
        ...reviewer,
        responsibilities: [
          ...reviewer.responsibilities,
          ...builder.responsibilities,
        ],
      },
      "duplicate-responsibility",
    ],
  ])("rejects an invalid assignment: %s → %s", (assignment, code) => {
    expect(validate(withReviewer(assignment))).toMatchObject({
      valid: false,
      code,
    });
  });

  it.each([
    [
      { id: "unregistered", evidenceIds: ["report"], criterionIds: [] },
      "unknown-responsibility",
    ],
    [
      { id: "qa", evidenceIds: [], criterionIds: ["behavior"] },
      "evidence-mismatch",
    ],
    [
      { id: "qa", evidenceIds: ["wrong-report"], criterionIds: ["behavior"] },
      "evidence-mismatch",
    ],
    [
      {
        id: "qa",
        evidenceIds: ["acceptance-results"],
        criterionIds: ["undeclared"],
      },
      "unknown-criterion",
    ],
    [
      { id: "qa", evidenceIds: ["acceptance-results"], criterionIds: [] },
      "missing-criterion-coverage",
    ],
  ])("rejects an invalid responsibility claim: %j", (claim, code) => {
    const [, codeReview] = reviewer.responsibilities;
    expect(
      validate(
        withReviewer({ ...reviewer, responsibilities: [claim, codeReview] }),
      ),
    ).toMatchObject({
      valid: false,
      code,
    });
  });

  it("requires evidence for each composed responsibility, not just one assignment deliverable", () => {
    const [, documentation] = builder.responsibilities;
    const implementation = {
      id: "implement",
      evidenceIds: ["patch"],
      criterionIds: ["behavior"],
    };
    expect(
      validate(
        withBuilder({
          ...builder,
          responsibilities: [implementation, documentation],
        }),
      ),
    ).toMatchObject({
      code: "evidence-mismatch",
      path: "assignments[0].responsibilities[0].evidenceIds",
    });
  });

  it("does not combine one responsibility's permissions with another's by union", () => {
    const narrower = {
      ...authorization,
      permissionGrants: authorization.permissionGrants.filter(
        ({ responsibilityId }) => responsibilityId !== "document",
      ),
    };
    expect(validateSyntheticPlan(plan, policy, narrower)).toMatchObject({
      code: "unauthorized-permission",
    });
  });

  it("rejects an out-of-scope permission even if listed as a grant", () => {
    const intent = { scopeId: "elsewhere", permissionId: "write" };
    const expanded = {
      ...authorization,
      permissionGrants: [
        ...authorization.permissionGrants,
        ...builder.responsibilities.map(({ id }) => ({
          ...intent,
          responsibilityId: id,
        })),
      ],
    };
    expect(
      validateSyntheticPlan(
        withBuilder({ ...builder, permissions: [intent] }),
        policy,
        expanded,
      ),
    ).toMatchObject({ code: "unauthorized-permission" });
  });

  it("rejects a forbidden combination of individually granted permissions, even at different scopes", () => {
    const publish = { scopeId: "notes", permissionId: "publish" };
    const grants = builder.responsibilities.map(({ id }) => ({
      ...publish,
      responsibilityId: id,
    }));
    const expanded = {
      ...authorization,
      permissionGrants: [...authorization.permissionGrants, ...grants],
    };
    const proposed = withBuilder({
      ...builder,
      permissions: [...builder.permissions, publish],
    });
    expect(validateSyntheticPlan(proposed, policy, expanded)).toMatchObject({
      code: "incompatible-permissions",
    });
  });

  it("requires independent verification and disallows it in the builder's assignment", () => {
    expect(validate({ ...plan, assignments: [builder] })).toMatchObject({
      code: "missing-responsibility",
    });
    expect(
      validate({
        ...plan,
        assignments: [
          {
            ...builder,
            responsibilities: [
              ...builder.responsibilities,
              ...reviewer.responsibilities,
            ],
          },
        ],
      }),
    ).toMatchObject({ code: "self-review" });
  });

  it("honors mandatory review coverage and placement from trusted higher-risk policy", () => {
    const highRisk = higherRiskStory();
    const [security, ui, ux] = highRisk.specialistAssignments;
    if (!security || !ui || !ux)
      throw new Error("Expected security, UI and UX fixture assignments");
    const check = (value: unknown) =>
      validateSyntheticPlan(value, highRisk.policy, highRisk.authorization);
    const coalesce = (first: typeof security, second: typeof security) => ({
      ...first,
      responsibilities: [...first.responsibilities, ...second.responsibilities],
    });

    expect(check(highRisk.plan)).toEqual({ valid: true });
    expect(
      check({ ...highRisk.plan, assignments: [builder, reviewer, ui, ux] }),
    ).toMatchObject({
      code: "missing-responsibility",
    });
    expect(
      check({
        ...highRisk.plan,
        assignments: [builder, reviewer, security, ui],
      }),
    ).toMatchObject({
      code: "missing-responsibility",
    });
    expect(
      check({
        ...highRisk.plan,
        assignments: [builder, reviewer, coalesce(security, ui), ux],
      }),
    ).toMatchObject({ code: "incompatible-responsibilities" });
    expect(
      check({
        ...highRisk.plan,
        assignments: [builder, reviewer, security, coalesce(ui, ux)],
      }),
    ).toMatchObject({ code: "incompatible-responsibilities" });
  });
});

describe("dependencies", () => {
  const documentation = {
    ...builder,
    id: "publish-notes",
    sessionId: "documentation-session",
    responsibilities: builder.responsibilities.slice(1),
    skills: [],
    dependsOn: [builder.id],
  };
  const implementation = {
    ...builder,
    responsibilities: builder.responsibilities.slice(0, 1),
  };

  it("rejects an authorized documentation write after independent verification", () => {
    expect(
      validate({
        ...plan,
        assignments: [
          implementation,
          reviewer,
          { ...documentation, dependsOn: [reviewer.id] },
        ],
      }),
    ).toMatchObject({ valid: false, code: "premature-review" });
  });

  it("requires an ordering edge for the authorized documentation write", () => {
    expect(
      validate({
        ...plan,
        assignments: [implementation, documentation, reviewer],
      }),
    ).toMatchObject({ code: "premature-review" });
    expect(
      validate({
        ...plan,
        assignments: [
          implementation,
          documentation,
          { ...reviewer, dependsOn: [documentation.id] },
        ],
      }),
    ).toEqual({ valid: true });
  });

  it("does not depend on the declaration order", () => {
    expect(validate({ ...plan, assignments: [reviewer, builder] })).toEqual({
      valid: true,
    });
  });

  it.each([
    ["absent", "invalid-dependency"],
    [reviewer.id, "invalid-dependency"],
  ])("rejects dependency on %s", (id, code) => {
    expect(
      validate(withReviewer({ ...reviewer, dependsOn: [id] })),
    ).toMatchObject({ code });
  });

  it("rejects cyclic dependencies", () => {
    expect(
      validate(withBuilder({ ...builder, dependsOn: [reviewer.id] })),
    ).toMatchObject({
      code: "dependency-cycle",
    });
  });

  it("rejects a reviewer with no implementation prerequisite", () => {
    expect(
      validate(withReviewer({ ...reviewer, dependsOn: [] })),
    ).toMatchObject({ code: "premature-review" });
  });

  it("requires every independent review to follow all implementation assignments", () => {
    const otherBuilder = {
      ...builder,
      id: "other-engineering",
      sessionId: "another-build-session",
      responsibilities: [
        {
          id: "second-change",
          evidenceIds: ["second-patch"],
          criterionIds: [],
        },
      ],
      permissions: [],
      skills: [],
    };
    const expandedPolicy = {
      ...policy,
      responsibilities: [
        ...policy.responsibilities,
        {
          id: "second-change",
          kind: "implementation" as const,
          evidenceIds: ["second-patch"],
          relevantSkills: [],
        },
      ],
    };
    const check = (dependsOn: string[]) =>
      validateSyntheticPlan(
        {
          ...plan,
          assignments: [builder, otherBuilder, { ...reviewer, dependsOn }],
        },
        expandedPolicy,
        authorization,
      );
    expect(check([builder.id])).toMatchObject({ code: "premature-review" });
    expect(check([builder.id, otherBuilder.id])).toEqual({ valid: true });
  });
});

describe("permission effects and independent review", () => {
  const deliverableWrite = { scopeId: "feature", permissionId: "write" };
  const scratchWrite = { scopeId: "scratch", permissionId: "write" };

  function checkReviewWrite(
    permission: typeof deliverableWrite,
    permissionEffects: typeof policy.permissionEffects,
  ) {
    const workItem = {
      ...plan.workItem,
      scopeIds: [...plan.workItem.scopeIds, "scratch"],
    };
    return validateSyntheticPlan(
      {
        ...withReviewer({
          ...reviewer,
          permissions: [...reviewer.permissions, permission],
        }),
        workItem,
      },
      { ...policy, permissionEffects },
      {
        ...authorization,
        workItem,
        permissionGrants: [
          ...authorization.permissionGrants,
          ...reviewer.responsibilities.map(({ id }) => ({
            ...permission,
            responsibilityId: id,
          })),
        ],
      },
    );
  }

  it("rejects a deliverable-mutation permission even when granted for every review responsibility", () => {
    expect(
      checkReviewWrite(deliverableWrite, policy.permissionEffects),
    ).toMatchObject({
      code: "reviewer-deliverable-mutation",
      path: "assignments[1].permissions",
    });
  });

  it("allows the same write permission ID on a separately classified scratch/evidence scope", () => {
    expect(
      checkReviewWrite(scratchWrite, [
        ...policy.permissionEffects,
        { ...scratchWrite, effect: "non-deliverable" },
      ]),
    ).toEqual({ valid: true });
  });

  it("rejects granted writes with missing or ambiguous effect classifications", () => {
    expect(
      checkReviewWrite(scratchWrite, policy.permissionEffects),
    ).toMatchObject({
      code: "unclassified-permission",
    });
    expect(
      checkReviewWrite(deliverableWrite, [
        ...policy.permissionEffects,
        { ...deliverableWrite, effect: "non-deliverable" },
      ]),
    ).toMatchObject({ code: "unclassified-permission" });
  });
});

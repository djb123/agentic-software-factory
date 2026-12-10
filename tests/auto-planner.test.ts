import { describe, expect, it } from "vitest";
import {
  planAuto,
  validateSyntheticPlan,
  type AutoRoute,
  type ExecutionPlan,
} from "../src/index.js";
import { autoStory } from "./fixtures/auto-planner.js";

type Story = ReturnType<typeof autoStory>;

function propose({
  request,
  assessment,
  routing,
  policy,
  authorization,
}: Story) {
  return planAuto(request, assessment, routing, policy, authorization);
}

function ready(story: Story) {
  const result = propose(story);
  expect(result.status).toBe("ready");
  if (result.status !== "ready") throw new Error(JSON.stringify(result));
  expect(
    validateSyntheticPlan(
      result.plan,
      { ...story.policy, ...result.effectiveRequirements },
      story.authorization,
    ),
  ).toEqual({ valid: true });
  return result;
}

function teams(plan: ExecutionPlan): string[][] {
  return plan.assignments.map(({ responsibilities }) =>
    responsibilities.map(({ id }) => id),
  );
}

function updateRoute(
  story: Story,
  id: string,
  change: Partial<AutoRoute>,
): Story {
  return {
    ...story,
    routing: story.routing.map((route) =>
      route.responsibilityId === id ? { ...route, ...change } : route,
    ),
  };
}

describe("synthetic Auto planning", () => {
  it("plans a lean typo fix with no unrelated specialist and distinct proposed sessions", () => {
    const result = ready(autoStory());
    const [build, review] = result.plan.assignments;
    expect(teams(result.plan)).toEqual([["implement"], ["code-review", "qa"]]);
    expect(build?.sessionId).not.toBe(review?.sessionId);
    expect(review?.dependsOn).toEqual([build?.id]);
    expect(result.rationale.effort).toEqual({
      intent: "low",
      ruleIds: ["lean-core"],
    });
    expect(result.rationale.coverage).toContainEqual({
      responsibilityId: "security-review",
      ruleIds: ["security-impact", "critical-impact"],
      signalIds: ["security-privacy-auth", "critical-impact"],
      reason: "signal-absent",
      mandatory: false,
      included: false,
      skills: [],
    });
    expect(
      result.rationale.coverage.find(
        ({ responsibilityId }) => responsibilityId === "implement",
      )?.skills,
    ).toEqual([{ id: "make-change", version: "1" }]);
    expect(
      review?.responsibilities.find(({ id }) => id === "qa")?.criterionIds,
    ).toEqual(result.plan.workItem.criterionIds);
  });

  it("includes optional change notes only when relevant and composes with engineering", () => {
    const story = autoStory({ "documentation-change": "present" });
    const result = ready(story);
    expect(teams(result.plan)).toEqual([
      ["document", "implement"],
      ["code-review", "qa"],
    ]);
    expect(result.rationale.coverage).toContainEqual(
      expect.objectContaining({
        responsibilityId: "document",
        reason: "relevant-optional",
        mandatory: false,
        included: true,
      }),
    );
    const withoutRoute = ready({
      ...story,
      routing: story.routing.filter(
        ({ responsibilityId }) => responsibilityId !== "document",
      ),
    });
    expect(withoutRoute.rationale.coverage).toContainEqual(
      expect.objectContaining({
        responsibilityId: "document",
        reason: "optional-route-unavailable",
        included: false,
      }),
    );
    const unresolved = ready(
      autoStory({ "documentation-change": "conflicting" }),
    );
    expect(unresolved.rationale.coverage).toContainEqual(
      expect.objectContaining({
        responsibilityId: "document",
        reason: "optional-signal-unresolved",
        included: false,
      }),
    );
  });

  it("separates visual UI from UX/accessibility and places design before a dashboard build", () => {
    const result = ready(
      autoStory({ "complex-change": "present", "customer-facing": "present" }),
    );
    const [design, build, ...reviews] = result.plan.assignments;
    expect(teams(result.plan)).toEqual([
      ["technical-design"],
      ["implement"],
      ["code-review", "qa", "ui-review"],
      ["ux-review"],
    ]);
    expect(build?.dependsOn).toEqual([design?.id]);
    expect(
      reviews.every(({ dependsOn }) => dependsOn.includes(build?.id ?? "")),
    ).toBe(true);
    expect(
      reviews
        .flatMap(({ responsibilities }) => responsibilities)
        .find(({ id }) => id === "ux-review")?.evidenceIds,
    ).toContain("accessibility-findings");
    expect(
      result.effectiveRequirements.incompatibleResponsibilities,
    ).toContainEqual(["ui-review", "ux-review"]);
    expect(result.rationale.grouping.at(-1)).toMatchObject({
      phase: "verification",
      reason: "separated",
      splitReasons: ["incompatible-responsibilities"],
    });
    expect(result.rationale.effort).toEqual({
      intent: "medium",
      ruleIds: ["design-first", "customer-experience"],
    });
  });

  it("selects only applicable high-risk specialists and preserves baseline standalone coverage", () => {
    const story = autoStory({
      "security-privacy-auth": "present",
      "data-migration": "present",
      "critical-impact": "present",
    });
    const result = ready({
      ...story,
      policy: {
        ...story.policy,
        requiredResponsibilities: [
          ...story.policy.requiredResponsibilities,
          { id: "platform-review", placement: "standalone" },
        ],
        incompatibleResponsibilities: [["document", "implement"]],
      },
    });
    expect(teams(result.plan)).toEqual([
      ["implement"],
      ["code-review", "qa"],
      ["data-review"],
      ["platform-review"],
      ["security-review"],
    ]);
    expect(
      result.effectiveRequirements.requiredResponsibilities,
    ).toContainEqual({ id: "security-review", placement: "standalone" });
    expect(
      result.effectiveRequirements.incompatibleResponsibilities,
    ).toContainEqual(["document", "implement"]);
    expect(result.rationale.effort).toEqual({
      intent: "high",
      ruleIds: ["security-impact", "data-impact", "critical-impact"],
    });
    expect(result.rationale.coverage).toContainEqual(
      expect.objectContaining({
        responsibilityId: "security-review",
        mandatory: true,
        included: true,
        signalIds: ["security-privacy-auth", "critical-impact"],
      }),
    );
  });

  it("routes an infrastructure change without unrelated data or security specialists", () => {
    const result = ready(autoStory({ "platform-infrastructure": "present" }));
    expect(teams(result.plan)).toEqual([
      ["implement"],
      ["code-review", "qa"],
      ["platform-review"],
    ]);
    expect(result.rationale.effort).toEqual({
      intent: "high",
      ruleIds: ["platform-impact"],
    });
  });

  it("uses the lower request or authorization value and does not enforce advisory token intent", () => {
    const story = autoStory();
    const result = ready({
      ...story,
      request: {
        ...story.request,
        requestedLimits: {
          ...story.request.requestedLimits,
          maxAttemptsPerAssignment: 1,
          maxDurationMs: 60_000,
        },
      },
    });
    expect(result.plan.effectiveLimits).toEqual({
      maxAttemptsPerAssignment: 1,
      maxDurationMs: 30_000,
      maxConcurrency: 2,
    });
    expect(result.rationale.limits).toEqual({
      requested: result.plan.requestedLimits,
      effective: result.plan.effectiveLimits,
      cappedByAuthorization: ["maxDurationMs", "maxConcurrency"],
    });
    expect(result.plan.requestedLimits.tokenLimit?.enforcement).toBe(
      "advisory",
    );
    expect(result.plan.effectiveLimits).not.toHaveProperty("tokenLimit");
  });

  it("splits incompatible permissions or non-intersecting grants without losing needed permissions", () => {
    const story = autoStory({ "documentation-change": "present" });
    const readNotes = { scopeId: "notes", permissionId: "read" };
    const split = updateRoute(story, "document", { permissions: [readNotes] });
    split.policy = {
      ...split.policy,
      permissionEffects: [
        ...split.policy.permissionEffects,
        { ...readNotes, effect: "non-deliverable" },
      ],
      incompatiblePermissions: [["read", "write"]],
    };
    split.authorization = {
      ...split.authorization,
      permissionGrants: [
        ...split.authorization.permissionGrants,
        { ...readNotes, responsibilityId: "document" },
      ],
    };
    const { plan, rationale } = ready(split);
    expect(teams(plan)).toEqual([
      ["document"],
      ["implement"],
      ["code-review", "qa"],
    ]);
    expect(
      plan.assignments.slice(0, 2).map(({ permissions }) => permissions),
    ).toEqual([[readNotes], [{ scopeId: "feature", permissionId: "write" }]]);
    expect(rationale.grouping[1]?.splitReasons).toEqual([
      "incompatible-permissions",
    ]);
    const grantsOnly = ready({
      ...split,
      policy: { ...split.policy, incompatiblePermissions: [] },
    });
    expect(grantsOnly.rationale.grouping[1]?.splitReasons).toEqual([
      "grants-do-not-intersect",
    ]);
  });

  it("orders a separately placed deliverable writer before all verification, preserving R1", () => {
    const story = autoStory({ "documentation-change": "present" });
    const result = ready({
      ...story,
      policy: {
        ...story.policy,
        requiredResponsibilities: [
          ...story.policy.requiredResponsibilities,
          { id: "document", placement: "standalone" },
        ],
      },
    });
    const [document, build, review] = result.plan.assignments;
    expect(document?.permissions).toEqual([
      { scopeId: "feature", permissionId: "write" },
    ]);
    expect(review?.dependsOn).toEqual([document?.id, build?.id]);
    const postReview = result.plan.assignments.map((assignment) =>
      assignment.id === document?.id
        ? { ...assignment, dependsOn: [review?.id ?? "missing"] }
        : assignment.id === review?.id
          ? { ...assignment, dependsOn: [build?.id ?? "missing"] }
          : assignment,
    );
    expect(
      validateSyntheticPlan(
        { ...result.plan, assignments: postReview },
        { ...story.policy, ...result.effectiveRequirements },
        story.authorization,
      ),
    ).toMatchObject({ valid: false, code: "premature-review" });
  });

  it("keeps needed context versions in separate assignments rather than choosing one", () => {
    const story = autoStory();
    const newer = { id: "engineering-standards", version: "3" };
    const result = ready({
      ...updateRoute(story, "qa", { context: [newer] }),
      policy: {
        ...story.policy,
        knownContext: [...story.policy.knownContext, newer],
      },
      authorization: {
        ...story.authorization,
        allowedContext: [...story.authorization.allowedContext, newer],
      },
    });
    expect(teams(result.plan)).toEqual([
      ["implement"],
      ["code-review"],
      ["qa"],
    ]);
    expect(
      result.plan.assignments
        .slice(1)
        .map(({ context }) => context[0]?.version),
    ).toEqual(["2", "3"]);
    expect(result.rationale.grouping.at(-1)?.splitReasons).toEqual([
      "reference-version-conflict",
    ]);
  });

  it("reproduces byte-identical output when equivalent set-like inputs are reordered", () => {
    const story = autoStory({
      "complex-change": "present",
      "customer-facing": "present",
      "documentation-change": "present",
    });
    const original = ready(story);
    const flipItem = (item: Story["request"]["workItem"]) => ({
      ...item,
      scopeIds: item.scopeIds.toReversed(),
      criterionIds: item.criterionIds.toReversed(),
    });
    const rerun = ready({
      ...story,
      request: { ...story.request, workItem: flipItem(story.request.workItem) },
      assessment: {
        ...story.assessment,
        workItem: flipItem(story.assessment.workItem),
      },
      routing: story.routing.toReversed(),
      policy: {
        ...story.policy,
        responsibilities: story.policy.responsibilities.toReversed(),
        requiredResponsibilities:
          story.policy.requiredResponsibilities.toReversed(),
      },
      authorization: {
        ...story.authorization,
        workItem: flipItem(story.authorization.workItem),
        permissionGrants: story.authorization.permissionGrants.toReversed(),
      },
    });
    expect(JSON.stringify(rerun)).toBe(JSON.stringify(original));
  });
});

describe("blocked Auto planning", () => {
  it.each(["unknown", "conflicting"] as const)(
    "blocks %s authentication impact",
    (state) => {
      expect(propose(autoStory({ "security-privacy-auth": state }))).toEqual({
        status: "blocked",
        code: "unresolved-signal",
        next: "clarify-assessment",
        signalId: "security-privacy-auth",
        state,
      });
    },
  );

  it("blocks insufficient requirements instead of assigning a team", () => {
    expect(
      propose(autoStory({ "requirements-clear": "absent" })),
    ).toMatchObject({
      status: "blocked",
      code: "insufficient-requirements",
      signalId: "requirements-clear",
    });
  });

  it("rejects missing or invalid authorization and separately checks assessed and requested revisions", () => {
    const { request, assessment, routing, policy, authorization } = autoStory();
    const oldItem = {
      ...request.workItem,
      source: { ...request.workItem.source, revision: "r1" },
    };
    expect(planAuto(request, assessment, routing, policy, null)).toMatchObject({
      code: "missing-approval",
    });
    expect(
      planAuto(request, assessment, routing, policy, {
        ...authorization,
        maxLimits: {},
      }),
    ).toMatchObject({ code: "invalid-approval" });
    expect(
      planAuto(
        { ...request, workItem: oldItem },
        assessment,
        routing,
        policy,
        authorization,
      ),
    ).toMatchObject({ code: "approval-mismatch" });
    expect(
      planAuto(
        request,
        { ...assessment, workItem: oldItem },
        routing,
        policy,
        authorization,
      ),
    ).toMatchObject({ code: "assessment-mismatch" });
  });

  it("rejects unsolicited fields, absent signals, malformed provenance and duplicate routes without echoing data", () => {
    const { request, assessment, routing, policy, authorization } = autoStory();
    expect(
      planAuto(
        { ...request, notes: "raw story text" },
        assessment,
        routing,
        policy,
        authorization,
      ),
    ).toEqual({
      status: "blocked",
      code: "invalid-request",
      next: "correct-request",
    });
    expect(
      planAuto(
        request,
        { ...assessment, signals: {} },
        routing,
        policy,
        authorization,
      ),
    ).toMatchObject({ code: "invalid-assessment" });
    const signals = {
      ...assessment.signals,
      "customer-facing": {
        state: "present",
        provenance: { id: "raw story text", version: "1" },
      },
    };
    expect(
      planAuto(
        request,
        { ...assessment, signals },
        routing,
        policy,
        authorization,
      ),
    ).toEqual({
      status: "blocked",
      code: "invalid-assessment",
      next: "clarify-assessment",
    });
    expect(
      planAuto(
        request,
        assessment,
        [...routing, ...routing],
        policy,
        authorization,
      ),
    ).toMatchObject({ code: "invalid-routing" });
  });

  it("does not drop required coverage with a missing registry definition or routing entry", () => {
    const story = autoStory({ "security-privacy-auth": "present" });
    expect(
      propose({
        ...story,
        policy: {
          ...story.policy,
          responsibilities: story.policy.responsibilities.filter(
            ({ id }) => id !== "security-review",
          ),
        },
      }),
    ).toMatchObject({
      code: "unavailable-coverage",
      responsibilityId: "security-review",
    });
    expect(
      propose({
        ...story,
        routing: story.routing.filter(
          ({ responsibilityId }) => responsibilityId !== "security-review",
        ),
      }),
    ).toMatchObject({
      code: "unavailable-coverage",
      responsibilityId: "security-review",
    });
  });

  it("rejects a mandatory review registered as support", () => {
    const story = autoStory({ "security-privacy-auth": "present" });
    expect(
      propose({
        ...story,
        policy: {
          ...story.policy,
          responsibilities: story.policy.responsibilities.map((definition) =>
            definition.id === "security-review"
              ? { ...definition, kind: "support" }
              : definition,
          ),
        },
      }),
    ).toMatchObject({
      code: "invalid-coverage",
      responsibilityId: "security-review",
    });
  });

  it.each([
    ["unsupported-capability", { requiredCapabilities: ["not-available"] }],
    ["unknown-context", { context: [{ id: "not-registered", version: "1" }] }],
    [
      "unauthorized-context",
      { context: [{ id: "unrelated-context", version: "1" }] },
    ],
    [
      "unauthorized-permission",
      { permissions: [{ scopeId: "notes", permissionId: "write" }] },
    ],
  ] as const)("propagates final validator rejection: %s", (code, change) => {
    const result = propose(updateRoute(autoStory(), "implement", change));
    expect(result).toMatchObject({
      status: "blocked",
      code: "invalid-generated-plan",
      validation: { code },
      responsibilityIds: ["implement"],
    });
    expect(result).not.toHaveProperty("plan");
  });

  it("does not drop a relevant skill version missing from the known registry", () => {
    const story = autoStory();
    expect(
      propose({ ...story, policy: { ...story.policy, knownSkills: [] } }),
    ).toMatchObject({
      code: "invalid-generated-plan",
      validation: { code: "unknown-or-irrelevant-skill" },
    });
  });

  it("rejects an incompatible or unclassified necessary permission even in a singleton", () => {
    const story = autoStory();
    const read = { scopeId: "feature", permissionId: "read" };
    const split = updateRoute(story, "implement", {
      permissions: [
        ...(story.routing.find(
          ({ responsibilityId }) => responsibilityId === "implement",
        )?.permissions ?? []),
        read,
      ],
    });
    split.authorization = {
      ...split.authorization,
      permissionGrants: [
        ...split.authorization.permissionGrants,
        { ...read, responsibilityId: "implement" },
      ],
    };
    expect(
      propose({
        ...split,
        policy: {
          ...split.policy,
          incompatiblePermissions: [["read", "write"]],
        },
      }),
    ).toMatchObject({
      code: "invalid-generated-plan",
      validation: { code: "incompatible-permissions" },
    });
    expect(
      propose({ ...split, policy: { ...split.policy, permissionEffects: [] } }),
    ).toMatchObject({
      code: "invalid-generated-plan",
      validation: { code: "unclassified-permission" },
    });
  });

  it("rejects reviewer deliverable mutation even when the reviewer is explicitly granted it", () => {
    const story = autoStory();
    const write = { scopeId: "feature", permissionId: "write" };
    const review = updateRoute(story, "qa", { permissions: [write] });
    expect(
      propose({
        ...review,
        authorization: {
          ...story.authorization,
          permissionGrants: [
            ...story.authorization.permissionGrants,
            { ...write, responsibilityId: "qa" },
          ],
        },
      }),
    ).toMatchObject({
      code: "invalid-generated-plan",
      validation: { code: "reviewer-deliverable-mutation" },
    });
  });

  it("blocks a mandatory token cap rather than downgrading it to advisory", () => {
    const story = autoStory();
    expect(
      propose({
        ...story,
        request: {
          ...story.request,
          requestedLimits: {
            ...story.request.requestedLimits,
            tokenLimit: { maxTokens: 100, enforcement: "required" },
          },
        },
      }),
    ).toMatchObject({
      code: "invalid-generated-plan",
      validation: {
        code: "token-limit-not-enforceable",
        path: "requestedLimits.tokenLimit",
      },
    });
  });
});

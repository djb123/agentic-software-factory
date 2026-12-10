import type {
  Assignment,
  AttemptOutcome,
  ExecutionPlan,
  PlanAuthorization,
  ResponsibilityDefinition,
  SyntheticPlanPolicy,
  SyntheticStoryEvent,
} from "../../src/index.js";

const implementationSkill = { id: "make-change", version: "1" };
const reviewSkill = { id: "inspect-change", version: "1" };
const standards = { id: "engineering-standards", version: "2" };
const privateContext = { id: "unrelated-context", version: "1" };
const limits = {
  maxAttemptsPerAssignment: 2,
  maxDurationMs: 30_000,
  maxConcurrency: 2,
};

const responsibilities: readonly ResponsibilityDefinition[] = [
  {
    id: "implement",
    kind: "implementation",
    evidenceIds: ["patch", "self-tests"],
    relevantSkills: [implementationSkill],
  },
  {
    id: "document",
    kind: "support",
    evidenceIds: ["change-notes"],
    relevantSkills: [],
  },
  {
    id: "qa",
    kind: "independent-verification",
    evidenceIds: ["acceptance-results"],
    relevantSkills: [reviewSkill],
  },
  {
    id: "code-review",
    kind: "independent-verification",
    evidenceIds: ["code-findings"],
    relevantSkills: [reviewSkill],
  },
];

export function leanStory() {
  const workItem = {
    source: { system: "synthetic-backlog", id: "story-1", revision: "r2" },
    targetId: "sample/product",
    scopeIds: ["feature", "notes"],
    criterionIds: ["behavior", "maintainability"],
    approvalRef: "approval-2",
  };
  const builder = {
    id: "engineering",
    sessionId: "build-session",
    responsibilities: [
      {
        id: "implement",
        evidenceIds: ["patch", "self-tests"],
        criterionIds: ["behavior", "maintainability"],
      },
      { id: "document", evidenceIds: ["change-notes"], criterionIds: [] },
    ],
    skills: [implementationSkill],
    context: [standards],
    permissions: [{ scopeId: "feature", permissionId: "write" }],
    requiredCapabilities: ["structured-result"],
    effort: "medium",
    dependsOn: [],
  } satisfies Assignment;
  // A reusable verification preset is just a group of explicit responsibility claims.
  const verificationPreset = [
    {
      id: "qa",
      evidenceIds: ["acceptance-results"],
      criterionIds: ["behavior"],
    },
    {
      id: "code-review",
      evidenceIds: ["code-findings"],
      criterionIds: ["maintainability"],
    },
  ];
  const reviewer = {
    id: "verify",
    sessionId: "review-session",
    responsibilities: verificationPreset,
    skills: [reviewSkill],
    context: [standards],
    permissions: [{ scopeId: "feature", permissionId: "read" }],
    requiredCapabilities: ["structured-result"],
    effort: "low",
    dependsOn: [builder.id],
  } satisfies Assignment;
  const plan: ExecutionPlan = {
    schemaVersion: 1,
    workItem,
    assignments: [builder, reviewer],
    requestedLimits: {
      ...limits,
      maxConcurrency: 3,
      tokenLimit: { maxTokens: 10_000, enforcement: "advisory" },
    },
    effectiveLimits: { ...limits, maxConcurrency: 1 },
    effectiveRationale:
      "Compose engineering and verification separately; run at most one assignment at a time.",
  };
  const policy: SyntheticPlanPolicy = {
    responsibilities,
    knownSkills: [implementationSkill, reviewSkill],
    knownContext: [standards, privateContext],
    availableCapabilities: ["structured-result"],
    requiredResponsibilities: [
      { id: "implement", placement: "composable" },
      { id: "qa", placement: "composable" },
      { id: "code-review", placement: "composable" },
    ],
    incompatibleResponsibilities: [],
    incompatiblePermissions: [["write", "publish"]],
    permissionEffects: [
      {
        scopeId: "feature",
        permissionId: "write",
        effect: "deliverable-mutation",
      },
      { scopeId: "feature", permissionId: "read", effect: "non-deliverable" },
    ],
  };
  const authorization: PlanAuthorization = {
    workItem: structuredClone(workItem),
    allowedContext: [standards],
    permissionGrants: [
      {
        responsibilityId: "implement",
        scopeId: "feature",
        permissionId: "write",
      },
      {
        responsibilityId: "document",
        scopeId: "feature",
        permissionId: "write",
      },
      { responsibilityId: "qa", scopeId: "feature", permissionId: "read" },
      {
        responsibilityId: "code-review",
        scopeId: "feature",
        permissionId: "read",
      },
    ],
    maxLimits: limits,
  };
  return { plan, policy, authorization, builder, reviewer };
}

export function higherRiskStory() {
  const { plan, policy, authorization, builder, reviewer } = leanStory();
  const definitions: readonly ResponsibilityDefinition[] = [
    {
      id: "security-review",
      kind: "independent-verification",
      evidenceIds: ["security-findings"],
      relevantSkills: [],
    },
    {
      id: "ui-review",
      kind: "independent-verification",
      evidenceIds: ["visual-findings"],
      relevantSkills: [],
    },
    {
      id: "ux-review",
      kind: "independent-verification",
      evidenceIds: ["interaction-findings"],
      relevantSkills: [],
    },
  ];
  const specialistAssignments: Assignment[] = definitions.map(
    ({ id, evidenceIds }) => ({
      id: `assignment-${id}`,
      sessionId: `session-${id}`,
      responsibilities: [{ id, evidenceIds, criterionIds: [] }],
      skills: [],
      context: [],
      permissions: [],
      requiredCapabilities: [],
      effort: "medium",
      dependsOn: [reviewer.id], // Implementation is a transitive prerequisite.
    }),
  );

  return {
    plan: {
      ...plan,
      assignments: [...plan.assignments, ...specialistAssignments],
      effectiveRationale:
        "Trusted policy requires additional, separately placed review disciplines.",
    } satisfies ExecutionPlan,
    policy: {
      ...policy,
      responsibilities: [...policy.responsibilities, ...definitions],
      requiredResponsibilities: [
        ...policy.requiredResponsibilities,
        { id: "security-review", placement: "standalone" },
        { id: "ui-review", placement: "composable" },
        { id: "ux-review", placement: "composable" },
      ],
      incompatibleResponsibilities: [["ui-review", "ux-review"]],
    } satisfies SyntheticPlanPolicy,
    authorization,
    builder,
    reviewer,
    specialistAssignments,
  };
}

export const attemptOutcome: AttemptOutcome = {
  schemaVersion: 1,
  runId: "synthetic-run",
  assignmentId: "verify",
  attempt: 1,
  status: "succeeded",
  usage: { input: 100, cachedInput: 40, output: null },
  findings: [{ severity: "info", code: "accepted-with-note" }],
  evidence: [
    {
      responsibilityId: "qa",
      evidenceId: "acceptance-results",
      artifacts: [{ id: "synthetic-check-report", version: "1" }],
    },
  ],
};

export const storyEvents: readonly SyntheticStoryEvent[] = [
  { schemaVersion: 1, type: "story.started", runId: "synthetic-run" },
  {
    schemaVersion: 1,
    type: "attempt.started",
    runId: "synthetic-run",
    assignmentId: "verify",
    attempt: 1,
  },
  { schemaVersion: 1, type: "attempt.finished", outcome: attemptOutcome },
  {
    schemaVersion: 1,
    type: "story.finished",
    runId: "synthetic-run",
    status: "ready-for-human-review",
  },
];

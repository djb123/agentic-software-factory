import {
  autoSignalIds,
  type AutoAssessment,
  type AutoRoute,
  type AutoSignal,
  type ResponsibilityDefinition,
  type SyntheticPlanPolicy,
} from "../../src/index.js";
import { higherRiskStory } from "./synthetic-plan.js";

export function autoStory(
  states: Partial<
    Record<keyof AutoAssessment["signals"], AutoSignal["state"]>
  > = {},
) {
  const seed = higherRiskStory();
  const authorization = {
    ...seed.authorization,
    permissionGrants: [
      ...seed.authorization.permissionGrants,
      ...["ui-review", "ux-review"].map((responsibilityId) => ({
        responsibilityId,
        scopeId: "feature",
        permissionId: "read",
      })),
    ],
  };
  const base = seed.policy.responsibilities.map((definition) =>
    definition.id === "ux-review"
      ? {
          ...definition,
          evidenceIds: ["interaction-findings", "accessibility-findings"],
        }
      : definition,
  );
  const extra: ResponsibilityDefinition[] = [
    {
      id: "technical-design",
      kind: "support",
      evidenceIds: ["design-notes"],
      relevantSkills: [],
    },
    {
      id: "data-review",
      kind: "independent-verification",
      evidenceIds: ["migration-findings"],
      relevantSkills: [],
    },
    {
      id: "platform-review",
      kind: "independent-verification",
      evidenceIds: ["platform-findings"],
      relevantSkills: [],
    },
  ];
  const policy: SyntheticPlanPolicy = {
    ...seed.policy,
    responsibilities: [...base, ...extra],
    // Specialists are conditional in Auto; retain the lean mandatory baseline.
    requiredResponsibilities: seed.policy.requiredResponsibilities.slice(0, 3),
    incompatibleResponsibilities: [],
  };
  const routing: readonly AutoRoute[] = policy.responsibilities.map(
    (definition) => ({
      responsibilityId: definition.id,
      designPrerequisite: definition.id === "technical-design",
      skills: definition.relevantSkills,
      context: authorization.allowedContext,
      permissions: authorization.permissionGrants
        .filter(({ responsibilityId }) => responsibilityId === definition.id)
        .map(({ scopeId, permissionId }) => ({ scopeId, permissionId })),
      requiredCapabilities: ["structured-result"],
    }),
  );
  const assessment = {
    workItem: structuredClone(authorization.workItem),
    signals: {
      "requirements-clear": assessmentFor("requirements-clear", "present"),
      "complex-change": assessmentFor("complex-change"),
      "customer-facing": assessmentFor("customer-facing"),
      "security-privacy-auth": assessmentFor("security-privacy-auth"),
      "data-migration": assessmentFor("data-migration"),
      "platform-infrastructure": assessmentFor("platform-infrastructure"),
      "critical-impact": assessmentFor("critical-impact"),
      "documentation-change": assessmentFor("documentation-change"),
    },
  } satisfies AutoAssessment;
  function assessmentFor(
    id: (typeof autoSignalIds)[number],
    fallback: AutoSignal["state"] = "absent",
  ): AutoSignal {
    return {
      state: states[id] ?? fallback,
      provenance: { id: `fixture-${id}`, version: "1" },
    };
  }
  const request = {
    workItem: seed.plan.workItem,
    requestedLimits: seed.plan.requestedLimits,
  };
  return { request, assessment, routing, policy, authorization };
}

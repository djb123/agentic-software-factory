import {
  loadFoundationalSkillCatalog,
  planAuto,
  type SkillInstructionBudget,
  type VersionedReference,
} from "../../src/index.js";
import type { autoStory } from "./auto-planner.js";

// Explicit caller configuration, not discovery from the catalog or the work item.
// Specification and delivery stay registered but have no Auto route.
const skillByResponsibility = new Map<string, VersionedReference>([
  ["implement", { id: "implementation", version: "1.0.0" }],
  ["qa", { id: "acceptance-verification", version: "1.0.0" }],
  ["code-review", { id: "code-review", version: "1.0.0" }],
  ["security-review", { id: "security-review", version: "1.0.0" }],
]);

function skillsFor(responsibilityId: string): VersionedReference[] {
  const skill = skillByResponsibility.get(responsibilityId);
  return skill ? [skill] : [];
}

export function prepareCatalogStory(
  root: string,
  story: ReturnType<typeof autoStory>,
  budget: SkillInstructionBudget,
) {
  const catalog = loadFoundationalSkillCatalog(root);
  if (catalog.status === "blocked") return catalog;

  const { request, assessment, authorization } = story;
  const routing = story.routing.map((route) => ({
    ...route,
    skills: skillsFor(route.responsibilityId),
  }));
  const policy = {
    ...story.policy,
    knownSkills: catalog.knownSkills,
    responsibilities: story.policy.responsibilities.map((definition) => ({
      ...definition,
      relevantSkills: skillsFor(definition.id),
    })),
  };
  const proposed = planAuto(
    request,
    assessment,
    routing,
    policy,
    authorization,
  );
  if (proposed.status === "blocked") return proposed;

  const manifests = [];
  for (const assignment of proposed.plan.assignments) {
    const selection = catalog.select(assignment, routing, budget);
    if (selection.status === "blocked") {
      return { ...selection, assignmentId: assignment.id };
    }
    // The synthetic worker receives no instruction text or catalog/host access.
    manifests.push({ assignmentId: assignment.id, skills: selection.manifest });
  }
  return {
    status: "prepared" as const,
    plan: proposed.plan,
    policy: { ...policy, ...proposed.effectiveRequirements },
    authorization,
    manifests,
  };
}

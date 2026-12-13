import { isAutoRouting } from "../domain/auto-planner-input.js";
import {
  hasFields,
  isPositiveInteger,
  isReferenceList,
} from "../domain/boundary.js";
import type { Assignment, VersionedReference } from "../domain/contracts.js";

export const foundationalSkillBudgetCeiling = Object.freeze({
  maxSkills: 2,
  maxBytes: 8192,
});

export interface SkillInstructionBudget {
  readonly maxSkills: number;
  readonly maxBytes: number;
}

interface SkillContentIdentity {
  readonly skillSha256: string;
  readonly licenseSha256: string;
}

export interface SkillSelectionEntry {
  readonly ref: VersionedReference;
  readonly content: SkillContentIdentity;
  readonly bytes: number;
}

export interface ReviewedSkill extends SkillSelectionEntry {
  readonly body: string;
  readonly relevantResponsibilities: readonly string[];
}

type SelectionFailure =
  | {
      readonly code:
        | "invalid-skill-budget"
        | "invalid-skill-routing"
        | "planned-skills-mismatch";
    }
  | { readonly code: "missing-skill-version" | "conflicting-skill-versions" }
  | { readonly code: "irrelevant-skill"; readonly skillId: string }
  | {
      readonly code: "skill-budget-exceeded";
      readonly resource: "count" | "bytes";
    };

export type SkillSelection =
  | { readonly status: "blocked"; readonly reason: SelectionFailure }
  | {
      readonly status: "selected";
      /** Array position is selection order. Safe to report; no instruction text. */
      readonly manifest: readonly SkillSelectionEntry[];
      /** Full bodies only, in manifest order. Not diagnostic or trace data. */
      readonly instructions: readonly string[];
    };

function blocked(reason: SelectionFailure): SkillSelection {
  return { status: "blocked", reason };
}

function isBudget(value: unknown): value is SkillInstructionBudget {
  return (
    hasFields(value, ["maxSkills", "maxBytes"]) &&
    isPositiveInteger(value.maxSkills) &&
    value.maxSkills <= foundationalSkillBudgetCeiling.maxSkills &&
    isPositiveInteger(value.maxBytes) &&
    value.maxBytes <= foundationalSkillBudgetCeiling.maxBytes
  );
}

/** Must be called with an assignment from a validated plan and the same trusted Auto routes. */
export function selectAssignmentSkills(
  catalog: ReadonlyMap<string, ReviewedSkill>,
  assignment: Pick<Assignment, "responsibilities" | "skills">,
  routes: unknown,
  budget: unknown,
): SkillSelection {
  if (!isBudget(budget)) return blocked({ code: "invalid-skill-budget" });
  if (!isAutoRouting(routes)) return blocked({ code: "invalid-skill-routing" });
  const required = new Map<
    string,
    { version: string; responsibilityIds: string[] }
  >();
  for (const { id: responsibilityId } of assignment.responsibilities) {
    const route = routes.find(
      (entry) => entry.responsibilityId === responsibilityId,
    );
    if (!route) return blocked({ code: "invalid-skill-routing" });
    for (const { id, version } of route.skills) {
      const previous = required.get(id);
      if (!previous) {
        required.set(id, { version, responsibilityIds: [responsibilityId] });
      } else {
        if (previous.version !== version)
          return blocked({ code: "conflicting-skill-versions" });
        previous.responsibilityIds.push(responsibilityId);
      }
    }
  }
  if (
    assignment.skills.length !== required.size ||
    !isReferenceList(assignment.skills) ||
    assignment.skills.some(
      ({ id, version }) => required.get(id)?.version !== version,
    )
  ) {
    return blocked({ code: "planned-skills-mismatch" });
  }
  if (required.size > budget.maxSkills) {
    return blocked({ code: "skill-budget-exceeded", resource: "count" });
  }
  const manifest: SkillSelectionEntry[] = [];
  const instructions: string[] = [];
  let totalBytes = 0;
  for (const [id, { version, responsibilityIds }] of [...required].sort(
    ([a], [b]) => (a < b ? -1 : 1),
  )) {
    const skill = catalog.get(id);
    if (!skill || skill.ref.version !== version) {
      return blocked({ code: "missing-skill-version" });
    }
    if (
      !responsibilityIds.every((responsibilityId) =>
        skill.relevantResponsibilities.includes(responsibilityId),
      )
    ) {
      return blocked({ code: "irrelevant-skill", skillId: id });
    }
    totalBytes += skill.bytes;
    if (totalBytes > budget.maxBytes) {
      return blocked({ code: "skill-budget-exceeded", resource: "bytes" });
    }
    manifest.push({
      ref: { ...skill.ref },
      content: { ...skill.content },
      bytes: skill.bytes,
    });
    instructions.push(skill.body);
  }
  return { status: "selected", manifest, instructions };
}

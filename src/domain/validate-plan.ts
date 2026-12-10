import {
  hasFields,
  hasReference,
  isId,
  isIdList,
  isPositiveInteger,
  isReference,
  isReferenceList,
  listOf,
  uniqueBy,
} from "./boundary.js";
import type {
  Assignment,
  ExecutionPlan,
  PermissionIntent,
  PlanAuthorization,
  PlanLimits,
  ResponsibilityClaim,
  ResponsibilityDefinition,
  SyntheticPlanPolicy,
  WorkItemSnapshot,
} from "./contracts.js";

type PlanFailure = {
  readonly valid: false;
  readonly code:
    | "malformed-plan"
    | "missing-approval"
    | "approval-mismatch"
    | "limits-exceeded"
    | "token-limit-not-enforceable"
    | "duplicate-assignment"
    | "shared-session"
    | "unknown-responsibility"
    | "duplicate-responsibility"
    | "evidence-mismatch"
    | "unknown-criterion"
    | "missing-criterion-coverage"
    | "missing-responsibility"
    | "incompatible-responsibilities"
    | "unsupported-capability"
    | "unknown-context"
    | "unauthorized-context"
    | "unknown-or-irrelevant-skill"
    | "unauthorized-permission"
    | "incompatible-permissions"
    | "unclassified-permission"
    | "reviewer-deliverable-mutation"
    | "self-review"
    | "invalid-dependency"
    | "dependency-cycle"
    | "premature-review";
  readonly path: string;
};

export type SyntheticPlanValidation = { readonly valid: true } | PlanFailure;

function reject(code: PlanFailure["code"], path: string): PlanFailure {
  return { valid: false, code, path };
}

export function isWorkItem(value: unknown): value is WorkItemSnapshot {
  return (
    hasFields(value, [
      "source",
      "targetId",
      "scopeIds",
      "criterionIds",
      "approvalRef",
    ]) &&
    hasFields(value.source, ["system", "id", "revision"]) &&
    isId(value.source.system) &&
    isId(value.source.id) &&
    isId(value.source.revision) &&
    isId(value.targetId) &&
    isIdList(value.scopeIds) &&
    value.scopeIds.length > 0 &&
    isIdList(value.criterionIds) &&
    value.criterionIds.length > 0 &&
    isId(value.approvalRef)
  );
}

function isClaim(value: unknown): value is ResponsibilityClaim {
  return (
    hasFields(value, ["id", "evidenceIds", "criterionIds"]) &&
    isId(value.id) &&
    isIdList(value.evidenceIds) &&
    isIdList(value.criterionIds)
  );
}

export function isPermission(value: unknown): value is PermissionIntent {
  return (
    hasFields(value, ["scopeId", "permissionId"]) &&
    isId(value.scopeId) &&
    isId(value.permissionId)
  );
}

function isAssignment(value: unknown): value is Assignment {
  return (
    hasFields(value, [
      "id",
      "sessionId",
      "responsibilities",
      "skills",
      "context",
      "permissions",
      "requiredCapabilities",
      "effort",
      "dependsOn",
    ]) &&
    isId(value.id) &&
    isId(value.sessionId) &&
    listOf(value.responsibilities, isClaim) &&
    value.responsibilities.length > 0 &&
    isReferenceList(value.skills) &&
    isReferenceList(value.context) &&
    listOf(value.permissions, isPermission) &&
    uniqueBy(value.permissions, ({ scopeId, permissionId }) =>
      JSON.stringify([scopeId, permissionId]),
    ) &&
    isIdList(value.requiredCapabilities) &&
    (value.effort === "low" ||
      value.effort === "medium" ||
      value.effort === "high") &&
    isIdList(value.dependsOn)
  );
}

export const limitFields = [
  "maxAttemptsPerAssignment",
  "maxDurationMs",
  "maxConcurrency",
] as const;

export function isEffectiveLimits(value: unknown): value is PlanLimits {
  return (
    hasFields(value, limitFields) &&
    limitFields.every((key) => isPositiveInteger(value[key]))
  );
}

export function isRequestedLimits(
  value: unknown,
): value is ExecutionPlan["requestedLimits"] {
  return (
    hasFields(value, limitFields, ["tokenLimit"]) &&
    limitFields.every((key) => isPositiveInteger(value[key])) &&
    (!Object.hasOwn(value, "tokenLimit") ||
      (hasFields(value.tokenLimit, ["maxTokens", "enforcement"]) &&
        isPositiveInteger(value.tokenLimit.maxTokens) &&
        (value.tokenLimit.enforcement === "advisory" ||
          value.tokenLimit.enforcement === "required")))
  );
}

function isGrant(
  value: unknown,
): value is PlanAuthorization["permissionGrants"][number] {
  return (
    hasFields(value, ["responsibilityId", "scopeId", "permissionId"]) &&
    isId(value.responsibilityId) &&
    isId(value.scopeId) &&
    isId(value.permissionId)
  );
}

export function isPlanAuthorization(
  value: unknown,
): value is PlanAuthorization {
  return (
    hasFields(value, [
      "workItem",
      "allowedContext",
      "permissionGrants",
      "maxLimits",
    ]) &&
    isWorkItem(value.workItem) &&
    listOf(value.allowedContext, isReference) &&
    listOf(value.permissionGrants, isGrant) &&
    isEffectiveLimits(value.maxLimits)
  );
}

function sameIds(
  proposed: readonly string[],
  expected: readonly string[],
): boolean {
  const ids = new Set(proposed);
  return ids.size === expected.length && expected.every((id) => ids.delete(id));
}

export function matchesApproval(
  proposed: WorkItemSnapshot,
  approved: WorkItemSnapshot,
): boolean {
  return (
    proposed.source.system === approved.source.system &&
    proposed.source.id === approved.source.id &&
    proposed.source.revision === approved.source.revision &&
    proposed.targetId === approved.targetId &&
    proposed.approvalRef === approved.approvalRef &&
    sameIds(proposed.scopeIds, approved.scopeIds) &&
    sameIds(proposed.criterionIds, approved.criterionIds)
  );
}

export function conflicts(
  ids: ReadonlySet<string>,
  pairs: readonly (readonly [string, string])[],
): boolean {
  return pairs.some(([first, second]) => ids.has(first) && ids.has(second));
}

export function hasPermissionGrant(
  authorization: PlanAuthorization,
  responsibilityId: string,
  { scopeId, permissionId }: PermissionIntent,
): boolean {
  return authorization.permissionGrants.some(
    (grant) =>
      grant.responsibilityId === responsibilityId &&
      grant.scopeId === scopeId &&
      grant.permissionId === permissionId,
  );
}

function validateIntent(
  assignment: Assignment,
  definitions: readonly ResponsibilityDefinition[],
  policy: SyntheticPlanPolicy,
  authorization: PlanAuthorization,
  path: string,
): PlanFailure | undefined {
  if (
    assignment.requiredCapabilities.some(
      (id) => !policy.availableCapabilities.includes(id),
    )
  ) {
    return reject("unsupported-capability", `${path}.requiredCapabilities`);
  }
  for (const skill of assignment.skills) {
    if (
      !hasReference(policy.knownSkills, skill) ||
      !definitions.some(({ relevantSkills }) =>
        hasReference(relevantSkills, skill),
      )
    ) {
      return reject("unknown-or-irrelevant-skill", `${path}.skills`);
    }
  }
  for (const context of assignment.context) {
    if (!hasReference(policy.knownContext, context))
      return reject("unknown-context", `${path}.context`);
    if (!hasReference(authorization.allowedContext, context)) {
      return reject("unauthorized-context", `${path}.context`);
    }
  }
  for (const intent of assignment.permissions) {
    if (
      !authorization.workItem.scopeIds.includes(intent.scopeId) ||
      !definitions.every(({ id }) =>
        hasPermissionGrant(authorization, id, intent),
      )
    ) {
      return reject("unauthorized-permission", `${path}.permissions`);
    }
  }
  const permissions = new Set(
    assignment.permissions.map(({ permissionId }) => permissionId),
  );
  if (conflicts(permissions, policy.incompatiblePermissions)) {
    return reject("incompatible-permissions", `${path}.permissions`);
  }
}

function validateDependencies(
  assignments: readonly Assignment[],
  reviewPrerequisites: readonly Assignment[],
  reviews: readonly Assignment[],
): PlanFailure | undefined {
  const byId = new Map(
    assignments.map((assignment) => [assignment.id, assignment]),
  );
  const dependents = new Map(assignments.map(({ id }) => [id, [] as string[]]));
  const remaining = new Map(
    assignments.map(({ id, dependsOn }) => [id, dependsOn.length]),
  );
  const ready: string[] = [];
  for (const [index, { id, dependsOn }] of assignments.entries()) {
    if (dependsOn.length === 0) ready.push(id);
    for (const prerequisite of dependsOn) {
      const downstream = dependents.get(prerequisite);
      if (prerequisite === id || downstream === undefined) {
        return reject("invalid-dependency", `assignments[${index}].dependsOn`);
      }
      downstream.push(id);
    }
  }
  for (const id of ready) {
    for (const downstream of dependents.get(id) ?? []) {
      const count = (remaining.get(downstream) ?? 0) - 1;
      remaining.set(downstream, count);
      if (count === 0) ready.push(downstream);
    }
  }
  if (ready.length !== assignments.length)
    return reject("dependency-cycle", "assignments");

  for (const review of reviews) {
    const ancestors = new Set(review.dependsOn);
    for (const id of ancestors) {
      for (const prerequisite of byId.get(id)?.dependsOn ?? [])
        ancestors.add(prerequisite);
    }
    if (reviewPrerequisites.some(({ id }) => !ancestors.has(id))) {
      return reject(
        "premature-review",
        `assignments[${assignments.indexOf(review)}].dependsOn`,
      );
    }
  }
}

function validateAssignments(
  assignments: readonly Assignment[],
  policy: SyntheticPlanPolicy,
  authorization: PlanAuthorization,
): PlanFailure | undefined {
  if (!uniqueBy(assignments, ({ id }) => id))
    return reject("duplicate-assignment", "assignments");
  if (!uniqueBy(assignments, ({ sessionId }) => sessionId))
    return reject("shared-session", "assignments");

  const registry = new Map(
    policy.responsibilities.map((definition) => [definition.id, definition]),
  );
  const placements = new Map<string, Assignment>();
  let hasImplementation = false;
  const reviewPrerequisites: Assignment[] = [];
  const reviews: Assignment[] = [];
  const verifiedCriteria = new Set<string>();
  const approvedCriteria = new Set(authorization.workItem.criterionIds);

  for (const [index, assignment] of assignments.entries()) {
    const path = `assignments[${index}]`;
    const definitions: ResponsibilityDefinition[] = [];
    for (const [claimIndex, claim] of assignment.responsibilities.entries()) {
      const claimPath = `${path}.responsibilities[${claimIndex}]`;
      const definition = registry.get(claim.id);
      if (!definition)
        return reject("unknown-responsibility", `${claimPath}.id`);
      if (placements.has(claim.id))
        return reject("duplicate-responsibility", `${claimPath}.id`);
      if (
        claim.evidenceIds.length === 0 ||
        !sameIds(claim.evidenceIds, definition.evidenceIds)
      ) {
        return reject("evidence-mismatch", `${claimPath}.evidenceIds`);
      }
      if (claim.criterionIds.some((id) => !approvedCriteria.has(id))) {
        return reject("unknown-criterion", `${claimPath}.criterionIds`);
      }
      if (definition.kind === "independent-verification") {
        for (const id of claim.criterionIds) verifiedCriteria.add(id);
      }
      definitions.push(definition);
      placements.set(claim.id, assignment);
    }
    const kinds = new Set(definitions.map(({ kind }) => kind));
    if (kinds.has("implementation") && kinds.has("independent-verification")) {
      return reject("self-review", `${path}.responsibilities`);
    }
    if (
      conflicts(
        new Set(definitions.map(({ id }) => id)),
        policy.incompatibleResponsibilities,
      )
    ) {
      return reject(
        "incompatible-responsibilities",
        `${path}.responsibilities`,
      );
    }
    const failure = validateIntent(
      assignment,
      definitions,
      policy,
      authorization,
      path,
    );
    if (failure) return failure;

    let mayMutateDeliverables = false;
    for (const { scopeId, permissionId } of assignment.permissions) {
      const [classification, ...duplicates] = policy.permissionEffects.filter(
        (entry) =>
          entry.scopeId === scopeId && entry.permissionId === permissionId,
      );
      if (
        !classification ||
        duplicates.length > 0 ||
        (classification.effect !== "deliverable-mutation" &&
          classification.effect !== "non-deliverable")
      ) {
        return reject("unclassified-permission", `${path}.permissions`);
      }
      if (classification.effect === "deliverable-mutation")
        mayMutateDeliverables = true;
    }
    const implementsStory = kinds.has("implementation");
    if (implementsStory) hasImplementation = true;
    if (implementsStory || mayMutateDeliverables)
      reviewPrerequisites.push(assignment);
    if (kinds.has("independent-verification")) {
      if (mayMutateDeliverables) {
        return reject("reviewer-deliverable-mutation", `${path}.permissions`);
      }
      reviews.push(assignment);
    }
  }

  if (!hasImplementation || reviews.length === 0) {
    return reject("missing-responsibility", "assignments");
  }
  for (const { id, placement } of policy.requiredResponsibilities) {
    const assignment = placements.get(id);
    if (!assignment) return reject("missing-responsibility", "assignments");
    if (
      placement === "standalone" &&
      assignment.responsibilities.length !== 1
    ) {
      return reject(
        "incompatible-responsibilities",
        `assignments[${assignments.indexOf(assignment)}].responsibilities`,
      );
    }
  }
  if (verifiedCriteria.size !== approvedCriteria.size) {
    return reject("missing-criterion-coverage", "assignments");
  }
  return validateDependencies(assignments, reviewPrerequisites, reviews);
}

/** Checks a decoded synthetic proposal. Success is not authority to dispatch anything. */
export function inspectSyntheticPlan(
  value: unknown,
  policy: SyntheticPlanPolicy,
  authorization: PlanAuthorization | null,
): { readonly valid: true; readonly plan: ExecutionPlan } | PlanFailure {
  if (
    !hasFields(value, [
      "schemaVersion",
      "workItem",
      "assignments",
      "requestedLimits",
      "effectiveLimits",
      "effectiveRationale",
    ]) ||
    value.schemaVersion !== 1
  ) {
    return reject("malformed-plan", "plan");
  }
  if (!isWorkItem(value.workItem)) return reject("malformed-plan", "workItem");
  if (!isRequestedLimits(value.requestedLimits))
    return reject("malformed-plan", "requestedLimits");
  if (!isEffectiveLimits(value.effectiveLimits))
    return reject("malformed-plan", "effectiveLimits");
  if (
    typeof value.effectiveRationale !== "string" ||
    value.effectiveRationale.length > 1024 ||
    value.effectiveRationale.trim().length === 0
  ) {
    return reject("malformed-plan", "effectiveRationale");
  }
  if (
    !listOf(value.assignments, isAssignment) ||
    value.assignments.length === 0
  ) {
    return reject("malformed-plan", "assignments");
  }

  if (!authorization) return reject("missing-approval", "workItem.approvalRef");
  if (!matchesApproval(value.workItem, authorization.workItem)) {
    return reject("approval-mismatch", "workItem");
  }
  const { requestedLimits, effectiveLimits } = value;
  if (
    !isEffectiveLimits(authorization.maxLimits) ||
    !limitFields.every(
      (key) =>
        effectiveLimits[key] <= requestedLimits[key] &&
        effectiveLimits[key] <= authorization.maxLimits[key],
    )
  ) {
    return reject("limits-exceeded", "effectiveLimits");
  }
  if (requestedLimits.tokenLimit?.enforcement === "required") {
    return reject("token-limit-not-enforceable", "requestedLimits.tokenLimit");
  }
  const failure = validateAssignments(value.assignments, policy, authorization);
  if (failure) return failure;
  return {
    valid: true,
    plan: {
      schemaVersion: 1,
      workItem: value.workItem,
      assignments: value.assignments,
      requestedLimits,
      effectiveLimits,
      effectiveRationale: value.effectiveRationale,
    },
  };
}

/** A valid proposal still carries no authority of its own. */
export function validateSyntheticPlan(
  value: unknown,
  policy: SyntheticPlanPolicy,
  authorization: PlanAuthorization | null,
): SyntheticPlanValidation {
  const checked = inspectSyntheticPlan(value, policy, authorization);
  return checked.valid ? { valid: true } : checked;
}

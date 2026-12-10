import {
  hasFields,
  isId,
  isIdList,
  isReference,
  isReferenceList,
  listOf,
  uniqueBy,
} from "./boundary.js";
import type {
  ExecutionPlan,
  PermissionIntent,
  PlanAuthorization,
  VersionedReference,
  WorkItemSnapshot,
} from "./contracts.js";
import {
  isEffectiveLimits,
  isPermission,
  isRequestedLimits,
  isWorkItem,
} from "./validate-plan.js";

export const autoSignalIds = [
  "requirements-clear",
  "complex-change",
  "customer-facing",
  "security-privacy-auth",
  "data-migration",
  "platform-infrastructure",
  "critical-impact",
  "documentation-change",
] as const;

export type AutoSignalId = (typeof autoSignalIds)[number];

export interface AutoSignal {
  readonly state: "present" | "absent" | "unknown" | "conflicting";
  /** Opaque, normalized evidence reference; not issue text or a retrieval target. */
  readonly provenance: VersionedReference;
}

export interface AutoPlanRequest {
  readonly workItem: WorkItemSnapshot;
  readonly requestedLimits: ExecutionPlan["requestedLimits"];
}

/** Caller-attested separately from the request. Shape checks cannot attest facts. */
export interface AutoAssessment {
  readonly workItem: WorkItemSnapshot;
  readonly signals: Readonly<Record<AutoSignalId, AutoSignal>>;
}

/** Caller-owned additions to the responsibility registry. All listed inputs are necessary. */
export interface AutoRoute {
  readonly responsibilityId: string;
  readonly designPrerequisite: boolean;
  readonly skills: readonly VersionedReference[];
  readonly context: readonly VersionedReference[];
  readonly permissions: readonly PermissionIntent[];
  readonly requiredCapabilities: readonly string[];
}

export const maxAutoEntries = 32;

function boundedList(value: unknown): value is readonly unknown[] {
  return Array.isArray(value) && value.length <= maxAutoEntries;
}

function isAutoWorkItem(value: unknown): value is WorkItemSnapshot {
  return (
    isWorkItem(value) &&
    boundedList(value.scopeIds) &&
    boundedList(value.criterionIds)
  );
}

export function isAutoPlanRequest(value: unknown): value is AutoPlanRequest {
  return (
    hasFields(value, ["workItem", "requestedLimits"]) &&
    isAutoWorkItem(value.workItem) &&
    isRequestedLimits(value.requestedLimits)
  );
}

function isSignal(value: unknown): value is AutoSignal {
  return (
    hasFields(value, ["state", "provenance"]) &&
    (value.state === "present" ||
      value.state === "absent" ||
      value.state === "unknown" ||
      value.state === "conflicting") &&
    isReference(value.provenance)
  );
}

export function isAutoAssessment(value: unknown): value is AutoAssessment {
  if (
    !hasFields(value, ["workItem", "signals"]) ||
    !isAutoWorkItem(value.workItem)
  ) {
    return false;
  }
  const { signals } = value;
  return (
    hasFields(signals, autoSignalIds) &&
    autoSignalIds.every((id) => isSignal(signals[id]))
  );
}

export function permissionKey({
  scopeId,
  permissionId,
}: PermissionIntent): string {
  return JSON.stringify([scopeId, permissionId]);
}

function isRoute(value: unknown): value is AutoRoute {
  return (
    hasFields(value, [
      "responsibilityId",
      "designPrerequisite",
      "skills",
      "context",
      "permissions",
      "requiredCapabilities",
    ]) &&
    isId(value.responsibilityId) &&
    typeof value.designPrerequisite === "boolean" &&
    boundedList(value.skills) &&
    isReferenceList(value.skills) &&
    boundedList(value.context) &&
    isReferenceList(value.context) &&
    boundedList(value.permissions) &&
    listOf(value.permissions, isPermission) &&
    uniqueBy(value.permissions, permissionKey) &&
    boundedList(value.requiredCapabilities) &&
    isIdList(value.requiredCapabilities)
  );
}

export function isAutoRouting(value: unknown): value is readonly AutoRoute[] {
  return (
    boundedList(value) &&
    listOf(value, isRoute) &&
    uniqueBy(value, ({ responsibilityId }) => responsibilityId)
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

export function isAutoAuthorization(
  value: unknown,
): value is PlanAuthorization {
  return (
    hasFields(value, [
      "workItem",
      "allowedContext",
      "permissionGrants",
      "maxLimits",
    ]) &&
    isAutoWorkItem(value.workItem) &&
    listOf(value.allowedContext, isReference) &&
    listOf(value.permissionGrants, isGrant) &&
    isEffectiveLimits(value.maxLimits)
  );
}

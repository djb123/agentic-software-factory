import {
  hasFields,
  isId,
  isNonnegativeInteger,
  isPositiveInteger,
  isReferenceList,
  listOf,
  uniqueBy,
} from "./boundary.js";
import type { AttemptOutcome, TokenUsage } from "./contracts.js";

function isTokenCount(value: unknown): value is number | null {
  return value === null || isNonnegativeInteger(value);
}

export function isCorrectionRequest(
  value: unknown,
): value is { readonly criterionId: string } {
  return hasFields(value, ["criterionId"]) && isId(value.criterionId);
}

export function isTokenUsage(value: unknown): value is TokenUsage {
  return (
    hasFields(value, ["input", "cachedInput", "output"]) &&
    isTokenCount(value.input) &&
    isTokenCount(value.cachedInput) &&
    isTokenCount(value.output) &&
    (value.input === null ||
      value.cachedInput === null ||
      value.cachedInput <= value.input)
  );
}

function isFinding(
  value: unknown,
): value is AttemptOutcome["findings"][number] {
  return (
    hasFields(value, ["severity", "code"]) &&
    (value.severity === "blocker" ||
      value.severity === "major" ||
      value.severity === "minor" ||
      value.severity === "info") &&
    isId(value.code)
  );
}

function isEvidence(
  value: unknown,
): value is AttemptOutcome["evidence"][number] {
  return (
    hasFields(value, ["responsibilityId", "evidenceId", "artifacts"]) &&
    isId(value.responsibilityId) &&
    isId(value.evidenceId) &&
    isReferenceList(value.artifacts) &&
    value.artifacts.length > 0
  );
}

/** Validates normalized metadata, not artifact contents, provenance or approval. */
export function isAttemptOutcome(value: unknown): value is AttemptOutcome {
  return (
    hasFields(
      value,
      [
        "schemaVersion",
        "runId",
        "assignmentId",
        "attempt",
        "status",
        "usage",
        "findings",
        "evidence",
      ],
      ["revision", "sessionId", "correction"],
    ) &&
    value.schemaVersion === 1 &&
    isId(value.runId) &&
    isId(value.assignmentId) &&
    isPositiveInteger(value.attempt) &&
    (Object.hasOwn(value, "revision") || Object.hasOwn(value, "sessionId")
      ? isNonnegativeInteger(value.revision) && isId(value.sessionId)
      : !Object.hasOwn(value, "correction")) &&
    (!Object.hasOwn(value, "correction") ||
      isCorrectionRequest(value.correction)) &&
    (value.status === "succeeded" ||
      value.status === "failed" ||
      value.status === "blocked" ||
      value.status === "timed-out" ||
      value.status === "cancelled") &&
    isTokenUsage(value.usage) &&
    listOf(value.findings, isFinding) &&
    listOf(value.evidence, isEvidence) &&
    uniqueBy(value.evidence, ({ responsibilityId, evidenceId }) =>
      JSON.stringify([responsibilityId, evidenceId]),
    )
  );
}

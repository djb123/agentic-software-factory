import {
  hasFields,
  isId,
  isNonnegativeInteger,
  isReferenceList,
  listOf,
  uniqueBy,
} from "../domain/boundary.js";
import type {
  SyntheticGateFailure,
  SyntheticGateIdentity,
  SyntheticGateResult,
} from "../domain/contracts.js";
import { isCorrectionRequest } from "../domain/outcome.js";

export type SyntheticGate = (
  gate: SyntheticGateIdentity & { readonly signal: AbortSignal },
) => unknown;

/** Caller-owned policy and in-memory adapter; never supplied by a plan or worker. */
export interface SyntheticQualityPolicy {
  /** All entries are mandatory, in the supplied order. */
  readonly gates: readonly { readonly id: string }[];
  readonly requestedMaxRevisions: number;
  readonly authorizedMaxRevisions: number;
  readonly runGate: SyntheticGate;
}

const maxGates = 8;
const maxRevisions = 3;
const maxGateEvidence = 16;

function isGateDefinition(value: unknown): value is { readonly id: string } {
  return hasFields(value, ["id"]) && isId(value.id);
}

export function isQualityPolicy(
  value: unknown,
): value is SyntheticQualityPolicy {
  return (
    hasFields(value, [
      "gates",
      "requestedMaxRevisions",
      "authorizedMaxRevisions",
      "runGate",
    ]) &&
    listOf(value.gates, isGateDefinition) &&
    value.gates.length > 0 &&
    uniqueBy(value.gates, ({ id }) => id) &&
    isNonnegativeInteger(value.requestedMaxRevisions) &&
    isNonnegativeInteger(value.authorizedMaxRevisions) &&
    value.requestedMaxRevisions <= value.authorizedMaxRevisions &&
    typeof value.runGate === "function"
  );
}

export function withinQualityBounds(policy: SyntheticQualityPolicy): boolean {
  return (
    policy.gates.length <= maxGates &&
    policy.requestedMaxRevisions <= maxRevisions
  );
}

function isGateResult(value: unknown): value is SyntheticGateResult {
  return (
    hasFields(
      value,
      ["schemaVersion", "runId", "gateId", "revision", "status", "evidence"],
      ["code", "correction"],
    ) &&
    value.schemaVersion === 1 &&
    isId(value.runId) &&
    isId(value.gateId) &&
    isNonnegativeInteger(value.revision) &&
    Array.isArray(value.evidence) &&
    value.evidence.length > 0 &&
    value.evidence.length <= maxGateEvidence &&
    isReferenceList(value.evidence) &&
    ((value.status === "passed" &&
      !Object.hasOwn(value, "code") &&
      !Object.hasOwn(value, "correction")) ||
      (value.status === "failed" &&
        Object.hasOwn(value, "code") &&
        isId(value.code) &&
        (!Object.hasOwn(value, "correction") ||
          isCorrectionRequest(value.correction))))
  );
}

export function inspectGateResult(
  value: unknown,
  identity: SyntheticGateIdentity,
):
  | { readonly result: SyntheticGateResult }
  | { readonly reason: SyntheticGateFailure } {
  try {
    if (!isGateResult(value)) return { reason: "malformed-gate-result" };
    if (
      value.runId !== identity.runId ||
      value.gateId !== identity.gateId ||
      value.revision !== identity.revision
    ) {
      return { reason: "gate-identity-mismatch" };
    }
    return { result: structuredClone(value) };
  } catch {
    return { reason: "malformed-gate-result" };
  }
}

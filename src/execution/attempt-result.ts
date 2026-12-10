import type {
  Assignment,
  AttemptIdentity,
  AttemptOutcome,
  SyntheticAttemptFailure,
  TokenUsage,
} from "../domain/contracts.js";
import { isAttemptOutcome } from "../domain/outcome.js";

export const maxAttemptMetadata = 64;
export const syntheticTransientFailureCode = "synthetic-transient-failure";

type CheckedOutcome = {
  readonly outcome: AttemptOutcome;
  readonly reason?: SyntheticAttemptFailure;
};

export function emptyOutcome(
  identity: AttemptIdentity,
  status: AttemptOutcome["status"],
  usage: TokenUsage = { input: null, cachedInput: null, output: null },
): AttemptOutcome {
  return {
    schemaVersion: 1,
    ...identity,
    status,
    usage,
    findings: [],
    evidence: [],
  };
}

export function inspectOutcome(
  value: unknown,
  identity: AttemptIdentity,
  assignment: Assignment,
): CheckedOutcome {
  try {
    if (!isAttemptOutcome(value)) {
      return {
        outcome: emptyOutcome(identity, "failed"),
        reason: "malformed-outcome",
      };
    }
    if (
      value.runId !== identity.runId ||
      value.assignmentId !== identity.assignmentId ||
      value.attempt !== identity.attempt
    ) {
      return {
        outcome: emptyOutcome(identity, "failed"),
        reason: "outcome-identity-mismatch",
      };
    }
    if (
      value.findings.length +
        value.evidence.reduce(
          (count, item) => count + 1 + item.artifacts.length,
          0,
        ) >
      maxAttemptMetadata
    ) {
      return {
        outcome: emptyOutcome(identity, "failed", { ...value.usage }),
        reason: "outcome-too-large",
      };
    }
    return assessOutcome(structuredClone(value), assignment);
  } catch {
    return {
      outcome: emptyOutcome(identity, "failed"),
      reason: "malformed-outcome",
    };
  }
}

function assessOutcome(
  outcome: AttemptOutcome,
  assignment: Assignment,
): CheckedOutcome {
  const expected = new Map(
    assignment.responsibilities.map(({ id, evidenceIds }) => [
      id,
      new Set(evidenceIds),
    ]),
  );
  for (const { responsibilityId, evidenceId } of outcome.evidence) {
    if (!expected.get(responsibilityId)?.delete(evidenceId)) {
      return {
        outcome: { ...outcome, status: "failed", evidence: [] },
        reason: "undeclared-evidence",
      };
    }
  }
  switch (outcome.status) {
    case "succeeded":
      if (
        outcome.findings.some(
          ({ severity }) => severity === "blocker" || severity === "major",
        )
      ) {
        return {
          outcome: { ...outcome, status: "blocked" },
          reason: "blocking-findings",
        };
      }
      return [...expected.values()].some((remaining) => remaining.size > 0)
        ? {
            outcome: { ...outcome, status: "failed" },
            reason: "missing-evidence",
          }
        : { outcome };
    case "failed": {
      const [finding] = outcome.findings;
      const transient =
        outcome.findings.length === 1 &&
        finding?.severity === "info" &&
        finding.code === syntheticTransientFailureCode;
      return {
        outcome,
        reason: transient ? "transient-failure" : "worker-failed",
      };
    }
    case "blocked":
      return { outcome, reason: "worker-blocked" };
    case "timed-out":
      return { outcome, reason: "worker-timed-out" };
    case "cancelled":
      return { outcome, reason: "unsolicited-cancellation" };
  }
}

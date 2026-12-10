import type { SyntheticPlanValidation } from "./validate-plan.js";

export interface VersionedReference {
  readonly id: string;
  readonly version: string;
}

export interface WorkItemSnapshot {
  readonly source: {
    readonly system: string;
    readonly id: string;
    readonly revision: string;
  };
  readonly targetId: string;
  readonly scopeIds: readonly string[];
  readonly criterionIds: readonly string[];
  readonly approvalRef: string;
}

export interface ResponsibilityDefinition {
  readonly id: string;
  readonly kind: "implementation" | "independent-verification" | "support";
  readonly evidenceIds: readonly string[];
  readonly relevantSkills: readonly VersionedReference[];
}

export interface ResponsibilityClaim {
  readonly id: string;
  readonly evidenceIds: readonly string[];
  readonly criterionIds: readonly string[];
}

export interface PermissionIntent {
  readonly scopeId: string;
  readonly permissionId: string;
}

export interface Assignment {
  readonly id: string;
  readonly sessionId: string;
  readonly responsibilities: readonly ResponsibilityClaim[];
  readonly skills: readonly VersionedReference[];
  readonly context: readonly VersionedReference[];
  readonly permissions: readonly PermissionIntent[];
  readonly requiredCapabilities: readonly string[];
  readonly effort: "low" | "medium" | "high";
  readonly dependsOn: readonly string[];
}

export interface PlanLimits {
  readonly maxAttemptsPerAssignment: number;
  readonly maxDurationMs: number;
  readonly maxConcurrency: number;
}

export interface ExecutionPlan {
  readonly schemaVersion: 1;
  readonly workItem: WorkItemSnapshot;
  readonly assignments: readonly Assignment[];
  readonly requestedLimits: PlanLimits & {
    readonly tokenLimit?: {
      readonly maxTokens: number;
      readonly enforcement: "advisory" | "required";
    };
  };
  readonly effectiveLimits: PlanLimits;
  readonly effectiveRationale: string;
}

/** Caller-owned configuration, never supplied by a plan, preset or skill. */
export interface SyntheticPlanPolicy {
  readonly responsibilities: readonly ResponsibilityDefinition[];
  readonly knownSkills: readonly VersionedReference[];
  readonly knownContext: readonly VersionedReference[];
  readonly availableCapabilities: readonly string[];
  readonly requiredResponsibilities: readonly {
    readonly id: string;
    readonly placement: "composable" | "standalone";
  }[];
  readonly incompatibleResponsibilities: readonly (readonly [string, string])[];
  readonly incompatiblePermissions: readonly (readonly [string, string])[];
  /** Classify each requested scope/permission pair independently of its grant. */
  readonly permissionEffects: readonly (PermissionIntent & {
    readonly effect: "deliverable-mutation" | "non-deliverable";
  })[];
}

/** A separate caller-owned record for one exact approved work-item snapshot. */
export interface PlanAuthorization {
  readonly workItem: WorkItemSnapshot;
  readonly allowedContext: readonly VersionedReference[];
  readonly permissionGrants: readonly (PermissionIntent & {
    readonly responsibilityId: string;
  })[];
  readonly maxLimits: PlanLimits;
}

/** Null means unavailable. Cached input is part of input, not extra usage. */
export interface TokenUsage {
  readonly input: number | null;
  readonly cachedInput: number | null;
  readonly output: number | null;
}

export interface AttemptIdentity {
  readonly runId: string;
  readonly assignmentId: string;
  readonly attempt: number;
  /** Present together only in gate-enabled runs. */
  readonly revision?: number;
  readonly sessionId?: string;
}

export interface AttemptOutcome extends AttemptIdentity {
  readonly schemaVersion: 1;
  readonly status:
    "succeeded" | "failed" | "blocked" | "timed-out" | "cancelled";
  readonly usage: TokenUsage;
  /** Structured, caller-normalized findings; no raw diagnostics or responses. */
  readonly findings: readonly {
    readonly severity: "blocker" | "major" | "minor" | "info";
    readonly code: string;
  }[];
  readonly evidence: readonly {
    readonly responsibilityId: string;
    readonly evidenceId: string;
    readonly artifacts: readonly VersionedReference[];
  }[];
  /** A request, not a grant. Only an eligible independent verifier may use it. */
  readonly correction?: { readonly criterionId: string };
}

export interface SyntheticGateIdentity {
  readonly runId: string;
  readonly gateId: string;
  readonly revision: number;
}

export type SyntheticGateResult = SyntheticGateIdentity & {
  readonly schemaVersion: 1;
  readonly evidence: readonly VersionedReference[];
} & (
    | { readonly status: "passed" }
    | {
        readonly status: "failed";
        readonly code: string;
        readonly correction?: { readonly criterionId: string };
      }
  );

export type SyntheticCorrection = {
  readonly criterionId: string;
} & (
  | { readonly code: "acceptance-mismatch"; readonly source: AttemptIdentity }
  | {
      readonly code: "quality-mismatch";
      readonly source: SyntheticGateIdentity;
    }
);

export type SyntheticGateFailure =
  | "malformed-gate-result"
  | "gate-identity-mismatch"
  | "gate-exception"
  | "gate-failed"
  | "invalid-correction";

export type SyntheticAttemptFailure =
  | "transient-failure"
  | "attempt-limit-reached"
  | "worker-failed"
  | "worker-blocked"
  | "worker-timed-out"
  | "unsolicited-cancellation"
  | "worker-exception"
  | "malformed-outcome"
  | "outcome-too-large"
  | "outcome-identity-mismatch"
  | "undeclared-evidence"
  | "missing-evidence"
  | "blocking-findings"
  | "invalid-correction";

export type SyntheticStoryStopReason =
  | {
      readonly code:
        | "invalid-run-id"
        | "missing-policy"
        | "invalid-authorization"
        | "unsupported-limits"
        | "unsupported-clock"
        | "invalid-quality-policy"
        | "unsupported-quality-limits"
        | "revision-limit-reached"
        | "human-cancelled"
        | "deadline-exceeded";
    }
  | {
      readonly code: "revision-attempt-budget-exhausted";
      readonly assignmentId: string;
    }
  | ({ readonly code: SyntheticGateFailure } & SyntheticGateIdentity)
  | {
      readonly code: "invalid-plan";
      readonly validation: Extract<SyntheticPlanValidation, { valid: false }>;
    }
  | ({
      readonly code: Exclude<SyntheticAttemptFailure, "transient-failure">;
    } & AttemptIdentity);

export type SyntheticStoryEvent = { readonly schemaVersion: 1 } & (
  | {
      readonly type: "story.started";
      readonly runId: string;
      readonly revision?: number;
    }
  | {
      readonly type: "revision.started";
      readonly runId: string;
      readonly revision: number;
      readonly corrections: readonly SyntheticCorrection[];
    }
  | ({ readonly type: "attempt.started" } & AttemptIdentity)
  | {
      readonly type: "attempt.finished";
      readonly outcome: AttemptOutcome;
      readonly reason?:
        | SyntheticAttemptFailure
        | "correction-requested"
        | "human-cancelled"
        | "deadline-exceeded"
        | "sibling-stopped";
    }
  | ({ readonly type: "attempt.retrying" } & AttemptIdentity)
  | ({ readonly type: "gate.started" } & SyntheticGateIdentity)
  | (SyntheticGateIdentity & {
      readonly type: "gate.finished";
      readonly result?: SyntheticGateResult;
      readonly reason?:
        | SyntheticGateFailure
        | "correction-requested"
        | "human-cancelled"
        | "deadline-exceeded";
    })
  | {
      readonly type: "story.finished";
      readonly runId: string | null;
      readonly revision?: number;
      readonly status: "ready-for-human-review" | "blocked" | "cancelled";
      readonly reason?: SyntheticStoryStopReason;
    }
);

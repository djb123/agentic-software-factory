import type {
  VersionedReference,
  WorkItemSnapshot,
} from "../domain/contracts.js";

export const discoveryLimitCeilings = Object.freeze({
  maxQuestions: 32,
  maxOptionsPerQuestion: 8,
  maxTextBytes: 4096,
  maxContextBytes: 65_536,
  maxProposalAttempts: 8,
  maxDurationMs: 900_000,
} as const);

export type DiscoveryLimits = {
  readonly [Limit in keyof typeof discoveryLimitCeilings]: number;
};

export type DiscoveryOrigin =
  | { readonly kind: "idea"; readonly request: VersionedReference }
  | { readonly kind: "issue"; readonly source: WorkItemSnapshot["source"] };

export interface DiscoveryEvidence {
  readonly id: string;
  readonly kind:
    | "source-claim"
    | "observed-fact"
    | "assumption"
    | "conflict"
    | "missing-evidence";
  readonly statement: string;
  readonly reference?: VersionedReference;
  /** A fact or conflict that requires evidence, not an answer by default. */
  readonly blocking: boolean;
}

export interface DiscoveryOption {
  readonly id: string;
  readonly label: string;
  readonly tradeoff: string;
}

export interface DiscoveryPrompt {
  readonly prompt: string;
  readonly reason: string;
  readonly evidenceIds: readonly string[];
  readonly options: readonly DiscoveryOption[];
  readonly recommendation?: {
    readonly optionId: string;
    readonly rationale: string;
  };
}

export interface DiscoveryQuestion extends DiscoveryPrompt {
  readonly id: string;
  readonly blocking: boolean;
  readonly prerequisites: readonly string[];
}

export interface DiscoveryIntake {
  readonly schemaVersion: 1;
  readonly sessionId: string;
  readonly targetId: string;
  readonly origin: DiscoveryOrigin;
  readonly request: string;
  readonly evidence: readonly DiscoveryEvidence[];
  readonly questions: readonly DiscoveryQuestion[];
}

export interface SpecificationCriterion {
  readonly id: string;
  readonly scopeId: string;
  /** Identifies one requirement within the scope, independent of criterion wording. */
  readonly requirementId: string;
  readonly statement: string;
}

export interface SpecificationContent {
  readonly title: string;
  readonly outcome: string;
  readonly scope: readonly {
    readonly id: string;
    readonly statement: string;
  }[];
  readonly exclusions: readonly string[];
  readonly criteria: readonly SpecificationCriterion[];
}

export interface TrustedDiscoveryBaseline {
  readonly snapshot: WorkItemSnapshot;
  readonly content: SpecificationContent;
  /** Prior retirements supplied by the trusted caller, not inferred from issue text. */
  readonly retiredCriterionIds: readonly string[];
}

export interface DraftCriterion extends SpecificationCriterion {
  readonly evidenceIds: readonly string[];
  readonly decisionIds: readonly string[];
}

export interface DraftContent extends SpecificationContent {
  readonly criteria: readonly DraftCriterion[];
}

export type DiscoveryAnswer =
  | { readonly kind: "option"; readonly optionId: string }
  | { readonly kind: "text"; readonly text: string };

export type DecisionStatus =
  | { readonly kind: "unanswered" }
  | { readonly kind: "answered"; readonly answer: DiscoveryAnswer }
  | { readonly kind: "deferred"; readonly reason?: string }
  | { readonly kind: "reconsider" };

export interface DiscoveryDecision {
  readonly question: DiscoveryQuestion;
  readonly status: DecisionStatus;
}

export interface DiscoveryRevision {
  readonly sessionId: string;
  readonly targetId: string;
  readonly origin: DiscoveryOrigin;
  readonly revision: number;
}

export type DiscoveryProposal =
  | { readonly kind: "draft" }
  | { readonly kind: "refresh"; readonly questionId: string };

export type DiscoveryCommand = { readonly expected: DiscoveryRevision } & (
  | {
      readonly type: "answer";
      readonly questionId: string;
      readonly answer: DiscoveryAnswer;
    }
  | {
      readonly type: "defer";
      readonly questionId: string;
      readonly reason?: string;
    }
  | { readonly type: "revisit" | "discuss"; readonly questionId: string }
  | { readonly type: "begin-proposal"; readonly proposal: DiscoveryProposal }
  | {
      readonly type: "submit-proposal";
      readonly payload: DraftContent | DiscoveryPrompt;
    }
  | { readonly type: "cancel" }
);

export interface SpecificationChanges {
  readonly added: readonly string[];
  readonly changed: readonly string[];
  readonly retired: readonly string[];
  readonly unchanged: readonly string[];
}

export interface DiscoveryDraft {
  readonly simulation: true;
  /** The response revision identifies these immutable draft bytes within the session. */
  readonly revision: number;
  /** Exact intake identity and revision of the inputs used to make the draft. */
  readonly basis: DiscoveryRevision;
  readonly content: DraftContent;
  readonly criterionChanges: SpecificationChanges;
  readonly scopeChanges: SpecificationChanges;
  readonly provisionalCriterionIds: readonly string[];
}

export const discoveryActions = {
  "invalid-limits":
    "Supply positive caller limits within the discovery ceilings.",
  "invalid-intake":
    "Correct the normalized intake, evidence or question graph.",
  "invalid-baseline":
    "Supply a trusted snapshot matching the issue and baseline content.",
  "invalid-command":
    "Correct the command and use the current session revision.",
  "stale-revision": "Reload the current view; reassess before resubmitting.",
  "invalid-time": "Supply nondecreasing elapsed milliseconds.",
  "time-limit": "Exit or start a new authorized session.",
  "context-limit":
    "Reduce the supplied text or context; nothing was truncated.",
  "attempt-limit":
    "Exit or start a new authorized session; there are no automatic retries.",
  cancelled: "Start a new session to continue discovery.",
  "unavailable-question":
    "Select an available decision or resolve its prerequisites first.",
  "deferred-decision":
    "Revisit or explicitly answer the deferred material decision.",
  "needs-reconsideration":
    "Reconsider the prompt and options after its prerequisites resolve.",
  "unresolved-decision": "Answer the material question; no default is applied.",
  "missing-material-evidence":
    "Supply better evidence in a fresh intake before content review.",
  "invalid-proposal":
    "Correct the fixture response and explicitly start another proposal.",
  "proposal-pending":
    "Submit the pending response or change the material inputs.",
  "no-proposal": "Begin a fixture proposal at the current revision.",
  "already-approved-review":
    "Review the existing exact baseline without generating a replacement.",
  "missing-criteria":
    "Supply observable acceptance criteria using the specification method.",
  "provisional-criterion":
    "Resolve the cited assumptions or decisions and regenerate the draft.",
} as const;

export type DiscoveryBlockerCode = keyof typeof discoveryActions;
export interface DiscoveryBlocker {
  readonly code: DiscoveryBlockerCode;
  readonly nextAction: (typeof discoveryActions)[DiscoveryBlockerCode];
}

export interface DiscoveryView {
  readonly simulation: true;
  readonly expected: DiscoveryRevision;
  readonly request: string;
  readonly evidence: readonly DiscoveryEvidence[];
  readonly baseline: TrustedDiscoveryBaseline | null;
  readonly decisions: readonly DiscoveryDecision[];
  readonly nextQuestion:
    | (DiscoveryQuestion & { readonly evidence: readonly DiscoveryEvidence[] })
    | null;
  readonly blockers: readonly DiscoveryBlocker[];
  readonly attemptsUsed: number;
  readonly pending: DiscoveryProposal | null;
  readonly draft: DiscoveryDraft | null;
  readonly review:
    | "needs-draft"
    | "incomplete"
    | "content-review"
    | "existing-baseline"
    | "cancelled";
}

export type DiscoveryCommandResult =
  | {
      readonly ok: true;
      readonly view: DiscoveryView;
      readonly discussion?: DiscoveryView["nextQuestion"];
    }
  | { readonly ok: false; readonly blocker: DiscoveryBlocker };

export interface DiscoverySession {
  read(elapsedMs: number): DiscoveryView;
  dispatch(command: unknown, elapsedMs: number): DiscoveryCommandResult;
}

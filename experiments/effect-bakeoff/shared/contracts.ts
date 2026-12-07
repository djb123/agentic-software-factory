/** Synthetic experiment only. No service credentials, repositories or framework types. */
export const roles = ["specification", "builder", "code-review", "qa"] as const;
export type AgentRole = (typeof roles)[number];
export type Stage = AgentRole | "acquire" | "quality-gate" | "cleanup";

export interface ApprovedIssue {
  kind: "approved-synthetic-issue";
  id: string;
  title: string;
  acceptanceCriteria: readonly string[];
}
export interface Finding {
  severity: "blocker" | "major" | "minor" | "info";
  message: string;
}
export type AgentResponse =
  | { role: "specification"; summary: string; acceptanceCriteria: string[] }
  | { role: "builder"; summary: string; artifact: "synthetic-patch" }
  | { role: "code-review" | "qa"; summary: string; findings: Finding[] };

/** Cached input is a subset of input, never added to it. Null means unavailable. */
export interface TokenUsage {
  input: number | null;
  cachedInput: number | null;
  output: number | null;
}
export interface UsageSummary {
  total: TokenUsage;
  known: { input: number; cachedInput: number; output: number };
  unavailable: { input: number; cachedInput: number; output: number };
  attempts: number;
}
export interface AgentRequest {
  runId: string;
  operationId: string;
  role: AgentRole;
  attempt: number;
  revision: number;
  issue: ApprovedIssue;
  specification: AgentResponse | null;
  implementation: AgentResponse | null;
  feedback: readonly Finding[];
}
export type FailureCode =
  | "transient"
  | "permanent"
  | "invalid_input"
  | "invalid_response"
  | "unexpected_exception"
  | "acquisition_failed"
  | "gate_execution_failed"
  | "cleanup_failed";
export interface Failure {
  code: FailureCode;
  stage: Stage;
  message: string;
  /** Only code=transient AND retryable=true permits retry. */
  retryable: boolean;
}
export type Result<T> =
  { ok: true; value: T } | { ok: false; failure: Failure };
export type AgentExecution =
  | { status: "response"; response: unknown; usage: TokenUsage }
  | { status: "failed"; failure: Failure; usage: TokenUsage }
  | { status: "cancelled"; usage: TokenUsage };
export interface AgentService {
  execute(request: AgentRequest, signal: AbortSignal): Promise<AgentExecution>;
}
export interface ValidationService {
  issue(value: unknown): Result<ApprovedIssue>;
  response(role: AgentRole, value: unknown): Result<AgentResponse>;
}
export interface Clock {
  /** Monotonic milliseconds; every deadline uses this clock. */
  now(): number;
  sleep(ms: number, signal: AbortSignal): Promise<void>;
}
export interface Lease {
  id: string;
}
export interface ResourceService {
  /** Failure means no ownership transferred. Successful transfer must be released. */
  acquire(signal: AbortSignal): Promise<Result<Lease>>;
  release(lease: Lease, signal: AbortSignal): Promise<Result<void>>;
}
export interface QualityGateResult {
  checks: readonly { name: string; passed: boolean }[];
}
export interface QualityGateService {
  evaluate(
    revision: number,
    signal: AbortSignal,
  ): Promise<Result<QualityGateResult>>;
}
export type PrimaryOutcome =
  | { status: "ready"; artifact: "synthetic-patch"; requiresHumanReview: true }
  | { status: "failed"; failure: Failure }
  | { status: "timeout"; stage: Stage | "workflow"; operationId: string | null }
  | { status: "cancelled"; reason: "human" }
  | {
      status: "escalated";
      reason: "revision_limit";
      findings: readonly Finding[];
    };
export type TerminalOutcome =
  | PrimaryOutcome
  | { status: "cleanup_failed"; failure: Failure; primary: PrimaryOutcome };
export interface WorkflowResult {
  outcome: TerminalOutcome;
  revisions: number;
  usage: UsageSummary;
}
export interface AttemptIdentity {
  operationId: string;
  stage: Stage;
  attempt: number;
  revision: number;
}
export type EventPayload =
  | { type: "workflow.started" }
  | ({ type: "attempt.started" } & AttemptIdentity)
  | ({
      type: "attempt.finished";
      status: "response" | "success" | "failed" | "timeout" | "cancelled";
      usage: TokenUsage | null;
    } & AttemptIdentity)
  | ({ type: "response.validated"; valid: boolean } & AttemptIdentity)
  | ({ type: "retry.scheduled"; delayMs: number } & AttemptIdentity)
  | {
      type: "reviews.completed";
      revision: number;
      findings: readonly Finding[];
    }
  | { type: "gate.completed"; revision: number; result: QualityGateResult }
  | { type: "revision.started"; revision: number; findings: readonly Finding[] }
  | { type: "resource.acquired"; leaseId: string }
  | { type: "resource.release.started"; leaseId: string }
  | { type: "resource.release.finished"; leaseId: string; ok: boolean }
  | { type: "workflow.stopping"; outcome: PrimaryOutcome }
  | { type: "delivery.ready" }
  | { type: "workflow.terminal"; outcome: TerminalOutcome };
export type ExecutionEvent = EventPayload & {
  runId: string;
  sequence: number;
  at: number;
};
export interface Dependencies {
  agents: AgentService;
  resources: ResourceService;
  gates: QualityGateService;
  validation: ValidationService;
  clock: Clock;
  emit(event: ExecutionEvent): void;
}
/** Implemented separately by each candidate after foundation approval. */
export type RunWorkflow = (
  input: unknown,
  context: { runId: string; signal: AbortSignal; dependencies: Dependencies },
) => Promise<WorkflowResult>;

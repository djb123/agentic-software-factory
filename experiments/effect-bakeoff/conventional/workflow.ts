import type {
  AgentResponse,
  AgentRole,
  AttemptIdentity,
  EventPayload,
  Failure,
  Finding,
  Lease,
  PrimaryOutcome,
  Result,
  RunWorkflow,
  Stage,
  TerminalOutcome,
  TokenUsage,
} from "../shared/contracts.js";
import { summarizeUsage } from "../shared/metrics.js";
import { policy } from "../shared/policy.js";

const missingUsage = (): TokenUsage => ({
  input: null,
  cachedInput: null,
  output: null,
});
const exception = (stage: Stage): Failure => ({
  code: "unexpected_exception",
  stage,
  retryable: false,
  message: `Unexpected ${stage} exception; inspect the injected service or validator.`,
});
interface Execution<T> {
  result: Result<T> | null;
  status: "response" | "success" | "failed" | "cancelled";
  usage: TokenUsage | null;
}

/** One invocation owns its workflow scope, attempts, lease and cleanup scope. */
export const runWorkflow: RunWorkflow = async (input, context) => {
  const { dependencies: deps, signal, runId } = context;
  const deadline = deps.clock.now() + policy.workflowTimeoutMs;
  const scope = new AbortController();
  const overallTimer = new AbortController();
  const samples: TokenUsage[] = [];
  let sequence = 0;
  let revisions = 0;
  let lease: Lease | null = null;
  let primary: PrimaryOutcome | null = null;
  let stoppedAt = 0;
  let currentStage: Stage = "specification";
  const emit = (payload: EventPayload): void =>
    deps.emit({ ...payload, runId, sequence: sequence++, at: deps.clock.now() });

  // Every terminal proposal passes the same precedence checkpoint. After latching,
  // abort propagation is synchronous, while joining remains the caller's duty.
  const stop = (proposed: PrimaryOutcome): void => {
    if (primary) return;
    primary = signal.aborted
      ? { status: "cancelled", reason: "human" }
      : deps.clock.now() >= deadline
        ? { status: "timeout", stage: "workflow", operationId: null }
        : proposed;
    stoppedAt = deps.clock.now();
    emit({ type: "workflow.stopping", outcome: primary });
    overallTimer.abort();
    scope.abort();
  };
  const checkpoint = (): boolean => {
    if (signal.aborted) stop({ status: "cancelled", reason: "human" });
    else if (deps.clock.now() >= deadline)
      stop({ status: "timeout", stage: "workflow", operationId: null });
    return primary !== null;
  };
  const humanCancelled = (): void =>
    stop({ status: "cancelled", reason: "human" });

  /** Join the service even after abort; never release while a call is in flight. */
  async function timed<T>(
    until: number,
    parent: AbortSignal | null,
    onTimeout: () => void,
    invoke: (operationSignal: AbortSignal) => Promise<T>,
  ): Promise<{ value: T } | { threw: true }> {
    const operation = new AbortController();
    const timer = new AbortController();
    const abort = (): void => operation.abort();
    if (parent?.aborted) abort();
    else parent?.addEventListener("abort", abort, { once: true });
    const timeout = deps.clock.sleep(Math.max(0, until - deps.clock.now()), timer.signal)
      .then(() => {
        onTimeout();
        operation.abort();
      }, () => {});
    try {
      return { value: await invoke(operation.signal) };
    } catch {
      return { threw: true };
    } finally {
      timer.abort();
      parent?.removeEventListener("abort", abort);
      await timeout;
    }
  }

  async function operation<T>(
    stage: Exclude<Stage, "cleanup">,
    revision: number,
    timeoutMs: number,
    invoke: (attempt: number, operationId: string, signal: AbortSignal) => Promise<Execution<T>>,
    validate?: (value: T) => Result<T>,
  ): Promise<T | null> {
    const operationId = `${runId}:${stage}:${revision}`;
    for (let attempt = 1; attempt <= policy.maxAttempts; attempt++) {
      if (checkpoint()) return null;
      currentStage = stage;
      const identity: AttemptIdentity = { operationId, stage, revision, attempt };
      const until = Math.min(deadline, deps.clock.now() + timeoutMs);
      emit({ type: "attempt.started", ...identity });
      const settled = await timed(until, scope.signal, () => stop({
        status: "timeout", stage, operationId,
      }), (attemptSignal) => invoke(attempt, operationId, attemptSignal));
      const execution: Execution<T> = "value" in settled ? settled.value : {
        result: { ok: false, failure: exception(stage) },
        status: scope.signal.aborted ? "cancelled" : "failed",
        usage: validate ? missingUsage() : null,
      };
      if (execution.usage) samples.push(execution.usage);
      // Metrics and late acquisition ownership survive a rejected boundary result.
      const expired = deps.clock.now() >= until;
      checkpoint();
      if (expired && !primary) stop({ status: "timeout", stage, operationId });
      emit({
        type: "attempt.finished", ...identity,
        status: expired && primary?.status === "timeout" ? "timeout" : execution.status,
        usage: execution.usage,
      });
      if (primary) return null;
      if (!execution.result) {
        stop({ status: "failed", failure: {
          ...exception(stage), message: `Unexpected ${stage} cancellation without a parent stop; inspect the injected service.`,
        } });
        return null;
      }
      let result = execution.result;
      if (result.ok && validate) {
        try {
          result = validate(result.value);
        } catch {
          stop({ status: "failed", failure: exception(stage) });
          return null;
        }
        emit({ type: "response.validated", ...identity, valid: result.ok });
        if (checkpoint()) return null;
      }
      if (result.ok) return result.value;
      const failure = result.failure;
      if (failure.code !== "transient" || !failure.retryable || attempt === policy.maxAttempts) {
        stop({ status: "failed", failure });
        return null;
      }
      const delayMs = policy.retryDelaysMs[attempt - 1]!;
      emit({ type: "retry.scheduled", ...identity, delayMs });
      try {
        await deps.clock.sleep(delayMs, scope.signal);
      } catch {
        if (!checkpoint()) stop({ status: "failed", failure: exception(stage) });
        return null;
      }
    }
    return null;
  }

  async function execute(): Promise<void> {
    if (checkpoint()) return;
    const issue = deps.validation.issue(input);
    if (checkpoint()) return;
    if (!issue.ok) {
      stop({ status: "failed", failure: issue.failure });
      return;
    }
    await operation("acquire", 0, policy.acquisitionTimeoutMs, async (_, __, attemptSignal) => {
      const result = await deps.resources.acquire(attemptSignal);
      if (result.ok) {
        lease = result.value;
        emit({ type: "resource.acquired", leaseId: lease.id });
      }
      return { result, status: result.ok ? "success" : "failed", usage: null };
    });
    if (checkpoint()) return;

    let specification: AgentResponse | null = null;
    let implementation: AgentResponse | null = null;
    let feedback: Finding[] = [];
    const agent = (role: AgentRole): Promise<AgentResponse | null> => operation(
      role, revisions, policy.agentTimeoutMs,
      async (attempt, operationId, attemptSignal) => {
        const result = await deps.agents.execute({
          runId, operationId, role, attempt, revision: revisions,
          issue: issue.value, specification, implementation, feedback,
        }, attemptSignal);
        return {
          result: result.status === "response"
            ? { ok: true, value: result.response }
            : result.status === "failed" ? { ok: false, failure: result.failure } : null,
          status: result.status,
          usage: result.usage,
        };
      },
      (value) => deps.validation.response(role, value),
    ) as Promise<AgentResponse | null>;

    specification = await agent("specification");
    if (!specification || checkpoint()) return;
    for (;;) {
      implementation = await agent("builder");
      if (!implementation || checkpoint()) return;
      // Invocation order provides role priority for same-checkpoint completions;
      // each review task owns its retries, and stop aborts its sibling scope.
      const [code, qa] = await Promise.all([agent("code-review"), agent("qa")]);
      if (checkpoint() || !code || !qa) return;
      if (!("findings" in code) || !("findings" in qa)) {
        stop({ status: "failed", failure: exception("code-review") });
        return;
      }
      const findings = [...code.findings, ...qa.findings];
      emit({ type: "reviews.completed", revision: revisions, findings });
      const gate = await operation("quality-gate", revisions, policy.gateTimeoutMs,
        async (_, __, attemptSignal) => {
          const result = await deps.gates.evaluate(revisions, attemptSignal);
          return { result, status: result.ok ? "success" : "failed", usage: null };
        });
      if (!gate || checkpoint()) return;
      emit({ type: "gate.completed", revision: revisions, result: gate });
      feedback = [...findings, ...gate.checks.filter((check) => !check.passed).map((check): Finding => ({
        severity: "major", message: `Quality gate failed: ${check.name}`,
      }))];
      const blocking = feedback.filter((finding) => finding.severity === "major" || finding.severity === "blocker");
      if (!blocking.length) {
        stop({ status: "ready", artifact: "synthetic-patch", requiresHumanReview: true });
        return;
      }
      if (revisions === policy.maxRevisions) {
        stop({ status: "escalated", reason: "revision_limit", findings: blocking });
        return;
      }
      revisions++;
      emit({ type: "revision.started", revision: revisions, findings: feedback });
    }
  }

  emit({ type: "workflow.started" });
  signal.addEventListener("abort", humanCancelled, { once: true });
  const overall = deps.clock.sleep(Math.max(0, deadline - deps.clock.now()), overallTimer.signal)
    .then(() => stop({ status: "timeout", stage: "workflow", operationId: null }), () => {});
  try {
    await execute();
  } catch {
    stop({ status: "failed", failure: exception(currentStage) });
  } finally {
    signal.removeEventListener("abort", humanCancelled);
    overallTimer.abort();
    await overall;
  }
  // execute joins both reviewers before returning. Cleanup never inherits abort.
  const original = primary ?? { status: "failed" as const, failure: exception(currentStage) };
  let outcome: TerminalOutcome = original;
  if (lease) {
    const owned: Lease = lease;
    const identity: AttemptIdentity = {
      operationId: `${runId}:cleanup:0`, stage: "cleanup", revision: revisions, attempt: 1,
    };
    emit({ type: "resource.release.started", leaseId: owned.id });
    emit({ type: "attempt.started", ...identity });
    const until = stoppedAt + policy.cleanupTimeoutMs;
    const released = await timed(until, null, () => {}, (cleanupSignal) => deps.resources.release(owned, cleanupSignal));
    const expired = deps.clock.now() >= until;
    const ok = !expired && "value" in released && released.value.ok;
    emit({ type: "attempt.finished", ...identity, status: expired ? "timeout" : ok ? "success" : "failed", usage: null });
    emit({ type: "resource.release.finished", leaseId: owned.id, ok });
    if (!ok) outcome = {
      status: "cleanup_failed", primary: original,
      failure: { code: "cleanup_failed", stage: "cleanup", retryable: false,
        message: "Synthetic resource release was not confirmed; inspect resource ownership before retrying the workflow." },
    };
  }
  if (outcome.status === "ready") emit({ type: "delivery.ready" });
  emit({ type: "workflow.terminal", outcome });
  return { outcome, revisions, usage: summarizeUsage(samples) };
};

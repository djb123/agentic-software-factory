import {
  Clock as EffectClock,
  Context,
  Duration,
  Effect,
  Layer,
  Schedule,
} from "effect";
import type {
  AgentExecution,
  AgentResponse,
  AgentRole,
  ApprovedIssue,
  AttemptIdentity,
  Clock,
  Dependencies,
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

const Services = Context.Service<Dependencies>("effect-bakeoff/Services");
const missingUsage: TokenUsage = {
  input: null,
  cachedInput: null,
  output: null,
};
const unexpected = (stage: Stage): Failure => ({
  code: "unexpected_exception",
  stage,
  retryable: false,
  message: `Unexpected exception at ${stage}; inspect the injected service or validator.`,
});

/** Every Effect sleep (including retry schedules) uses the common monotonic clock. */
function bridgeClock(clock: Clock): EffectClock.Clock {
  const nanos = () => BigInt(Math.trunc(clock.now() * 1_000_000));
  return {
    currentTimeMillisUnsafe: () => clock.now(),
    currentTimeMillis: Effect.sync(() => clock.now()),
    currentTimeNanosUnsafe: nanos,
    currentTimeNanos: Effect.sync(nanos),
    monotonicTimeNanosUnsafe: nanos,
    monotonicTimeNanos: Effect.sync(nanos),
    sleep: (duration) =>
      Effect.callback<void>((resume, signal) => {
        const pending = clock.sleep(Duration.toMillis(duration), signal).then(
          () => resume(Effect.void),
          () => {
            if (!signal.aborted)
              resume(Effect.die(new Error("Injected clock failed")));
          },
        );
        return Effect.promise(() => pending);
      }),
  };
}

export const runWorkflow: RunWorkflow = async (input, context) => {
  const { dependencies: deps, signal: human, runId } = context;
  const deadline = deps.clock.now() + policy.workflowTimeoutMs;
  const samples: TokenUsage[] = [];
  let sequence = 0;
  let revisions = 0;
  let lease: Lease | undefined;
  let primary: PrimaryOutcome | undefined;
  let cleanupFailure: Failure | undefined;
  let stoppedAt = 0;
  // Keep expired attempts observable until primary latching, even if their
  // Promise/fiber finalizers have already run at this checkpoint.
  const attempts = new Map<
    string,
    { stage: Stage; operationId: string; at: number }
  >();
  const emit = (payload: EventPayload): void =>
    deps.emit({
      ...payload,
      runId,
      sequence: sequence++,
      at: deps.clock.now(),
    });
  const checkpoint = (operation?: {
    stage: Stage;
    operationId: string;
    at: number;
  }): PrimaryOutcome | undefined => {
    if (primary) return primary;
    if (human.aborted) return { status: "cancelled", reason: "human" };
    if (deps.clock.now() >= deadline)
      return { status: "timeout", stage: "workflow", operationId: null };
    const expired = [
      ...attempts.values(),
      ...(operation ? [operation] : []),
    ].find((attempt) => deps.clock.now() >= attempt.at);
    if (expired)
      return {
        status: "timeout",
        stage: expired.stage,
        operationId: expired.operationId,
      };
    return undefined;
  };
  const stop = (outcome: PrimaryOutcome): PrimaryOutcome => {
    if (!primary) {
      primary = checkpoint() ?? outcome;
      stoppedAt = deps.clock.now();
      emit({ type: "workflow.stopping", outcome: primary });
    }
    return primary;
  };
  const pendingStops: {
    outcome: PrimaryOutcome;
    resume: (effect: Effect.Effect<never, PrimaryOutcome>) => void;
  }[] = [];
  const failTask = (
    outcome: PrimaryOutcome,
  ): Effect.Effect<never, PrimaryOutcome> =>
    Effect.callback((resume) => {
      pendingStops.push({ outcome, resume });
      if (pendingStops.length !== 1) return;
      // One arbitration checkpoint lets already-settled Promise continuations
      // report competing failures. It never advances time or waits for a sibling.
      queueMicrotask(() => {
        const waiting = pendingStops.splice(0);
        const stages: readonly Stage[] = [
          "specification",
          "builder",
          "code-review",
          "qa",
          "acquire",
          "quality-gate",
        ];
        const priority = (value: PrimaryOutcome) =>
          value.status === "failed" ? stages.indexOf(value.failure.stage) : -1;
        waiting.sort((a, b) => priority(a.outcome) - priority(b.outcome));
        const retained = stop(waiting[0]!.outcome);
        for (const contender of waiting)
          contender.resume(Effect.fail(retained));
      });
    });
  const ensureLive = Effect.suspend(() => {
    const stopped = checkpoint();
    return stopped ? Effect.fail(stop(stopped)) : Effect.void;
  });

  /** The callback finalizer joins the actual Promise, including late ownership/usage. */
  function attempt<T>(
    identity: AttemptIdentity,
    timeout: number,
    invoke: (signal: AbortSignal) => Promise<T>,
    classify: (value: T) => {
      status: "response" | "success" | "failed" | "cancelled";
      usage: TokenUsage | null;
    },
    acquired?: (value: T) => void,
  ): Effect.Effect<T, PrimaryOutcome> {
    return Effect.suspend(() => {
      const cleanup = identity.stage === "cleanup";
      const at = Math.min(
        deps.clock.now() + timeout,
        cleanup ? stoppedAt + policy.cleanupTimeoutMs : deadline,
      );
      const key = `${identity.operationId}/${identity.attempt}`;
      if (!cleanup) attempts.set(key, { ...identity, at });
      let returned: T | undefined;
      let thrown = false;
      let didReturn = false;
      const controller = new AbortController();
      emit({ type: "attempt.started", ...identity });
      const service = Effect.callback<T, PrimaryOutcome>((resume, signal) => {
        // Human abort is synchronous; fiber interruption may resume after a
        // service Promise continuation. Both must reach the same fresh signal.
        const abort = () => controller.abort();
        signal.addEventListener("abort", abort, { once: true });
        if (!cleanup) human.addEventListener("abort", abort, { once: true });
        if (signal.aborted || (!cleanup && human.aborted)) abort();
        const pending = (async () => invoke(controller.signal))()
          .then(
            (value) => {
              returned = value;
              didReturn = true;
              acquired?.(value);
              resume(Effect.succeed(value));
            },
            () => {
              thrown = true;
              resume(
                Effect.fail({
                  status: "failed",
                  failure: unexpected(identity.stage),
                }),
              );
            },
          )
          .finally(() => {
            signal.removeEventListener("abort", abort);
            if (!cleanup) human.removeEventListener("abort", abort);
          });
        return Effect.promise(() => pending);
      });
      const bounded = Effect.timeoutOrElse(service, {
        duration: Math.max(0, at - deps.clock.now()),
        orElse: () =>
          Effect.fail<PrimaryOutcome>({
            status: "timeout",
            stage: identity.stage,
            operationId: identity.operationId,
          }),
      });
      return bounded.pipe(
        Effect.ensuring(
          Effect.sync(() => {
            const result = didReturn ? classify(returned as T) : null;
            const usage =
              result?.usage ??
              (identity.stage === "acquire" ||
              identity.stage === "quality-gate" ||
              cleanup
                ? null
                : missingUsage);
            if (usage) samples.push(usage);
            const status =
              deps.clock.now() >= at
                ? "timeout"
                : (result?.status ??
                  (controller.signal.aborted
                    ? "cancelled"
                    : thrown
                      ? "failed"
                      : "cancelled"));
            emit({ type: "attempt.finished", ...identity, status, usage });
            if (!cleanup && deps.clock.now() < at) attempts.delete(key);
          }),
        ),
        Effect.flatMap((value) => {
          const terminal = cleanup
            ? deps.clock.now() >= at
              ? {
                  status: "timeout" as const,
                  stage: "cleanup" as const,
                  operationId: identity.operationId,
                }
              : undefined
            : checkpoint({ ...identity, at });
          return terminal ? Effect.fail(terminal) : Effect.succeed(value);
        }),
      );
    });
  }

  function operation<T, R>(
    stage: Stage,
    revision: number,
    execute: (identity: AttemptIdentity) => Effect.Effect<T, PrimaryOutcome, R>,
  ): Effect.Effect<T, PrimaryOutcome, R> {
    let count = 0;
    const operationId = `${runId}/${stage}/${revision}`;
    const task = Effect.gen(function* () {
      yield* ensureLive;
      return yield* execute({ stage, revision, operationId, attempt: ++count });
    });
    const schedule = Schedule.recurs(policy.maxAttempts - 1).pipe(
      Schedule.addDelay((metadata) =>
        Effect.sync(() => {
          const delayMs = policy.retryDelaysMs[count - 1]!;
          const outcome = metadata.input as PrimaryOutcome;
          if (
            outcome.status === "failed" &&
            outcome.failure.code === "transient" &&
            outcome.failure.retryable &&
            !checkpoint()
          )
            emit({
              type: "retry.scheduled",
              stage,
              revision,
              operationId,
              attempt: count,
              delayMs,
            });
          return delayMs;
        }),
      ),
    );
    return task.pipe(
      Effect.retry({
        schedule,
        while: (outcome) =>
          outcome.status === "failed" &&
          outcome.failure.code === "transient" &&
          outcome.failure.retryable &&
          !checkpoint(),
      }),
      Effect.catch(failTask),
    );
  }
  const fromResult = <T>(
    result: Result<T>,
  ): Effect.Effect<T, PrimaryOutcome> =>
    result.ok
      ? Effect.succeed(result.value)
      : Effect.fail({ status: "failed", failure: result.failure });
  function agent(
    role: AgentRole,
    issue: ApprovedIssue,
    specification: AgentResponse | null,
    implementation: AgentResponse | null,
    feedback: readonly Finding[],
  ): Effect.Effect<AgentResponse, PrimaryOutcome, Dependencies> {
    return operation(role, revisions, (identity) =>
      Effect.gen(function* () {
        const services = yield* Services;
        const result = yield* attempt<AgentExecution>(
          identity,
          policy.agentTimeoutMs,
          (signal) =>
            services.agents.execute(
              {
                ...identity,
                role,
                runId,
                issue,
                specification,
                implementation,
                feedback,
              },
              signal,
            ),
          (value) => ({
            status:
              value.status === "response"
                ? "response"
                : value.status === "failed"
                  ? "failed"
                  : "cancelled",
            usage: value.usage,
          }),
        );
        if (result.status === "failed")
          return yield* Effect.fail<PrimaryOutcome>({
            status: "failed",
            failure: result.failure,
          });
        if (result.status === "cancelled")
          return yield* Effect.fail<PrimaryOutcome>(
            checkpoint() ?? {
              status: "failed",
              failure: {
                ...unexpected(role),
                message: `Unexpected ${role} cancellation without a parent stop; inspect the injected agent service.`,
              },
            },
          );
        const validated = yield* Effect.try({
          try: () => services.validation.response(role, result.response),
          catch: () => ({
            status: "failed" as const,
            failure: unexpected(role),
          }),
        });
        emit({ type: "response.validated", ...identity, valid: validated.ok });
        return yield* fromResult(validated);
      }),
    );
  }
  const classifyResult = <T>(result: Result<T>) => ({
    status: result.ok ? ("success" as const) : ("failed" as const),
    usage: null,
  });

  const cleanup = Effect.gen(function* () {
    if (!primary) stop({ status: "failed", failure: unexpected("cleanup") });
    if (!lease) return;
    const owned = lease;
    emit({ type: "resource.release.started", leaseId: owned.id });
    const result = yield* attempt(
      {
        stage: "cleanup",
        revision: revisions,
        attempt: 1,
        operationId: `${runId}/cleanup`,
      },
      policy.cleanupTimeoutMs,
      (signal) => deps.resources.release(owned, signal),
      classifyResult,
    ).pipe(Effect.flatMap(fromResult), Effect.result);
    if (result._tag === "Failure")
      cleanupFailure = {
        code: "cleanup_failed",
        stage: "cleanup",
        retryable: false,
        message:
          "Resource release failed, threw or exceeded cleanup grace; inspect the owned synthetic lease.",
      };
    emit({
      type: "resource.release.finished",
      leaseId: owned.id,
      ok: !cleanupFailure,
    });
  });

  const workflow = Effect.gen(function* () {
    yield* ensureLive;
    const issue = yield* Effect.try({
      try: () => deps.validation.issue(input),
      catch: () => ({
        status: "failed" as const,
        failure: unexpected("acquire"),
      }),
    }).pipe(Effect.flatMap(fromResult));
    yield* operation("acquire", 0, (identity) =>
      attempt(
        identity,
        policy.acquisitionTimeoutMs,
        (signal) => deps.resources.acquire(signal),
        classifyResult,
        (result) => {
          if (result.ok) {
            lease = result.value;
            emit({ type: "resource.acquired", leaseId: lease.id });
          }
        },
      ).pipe(Effect.flatMap(fromResult)),
    );
    const specification = yield* agent("specification", issue, null, null, []);
    let feedback: readonly Finding[] = [];
    while (true) {
      const implementation = yield* agent(
        "builder",
        issue,
        specification,
        null,
        feedback,
      );
      const reviews = yield* Effect.all(
        [
          agent("code-review", issue, specification, implementation, []),
          agent("qa", issue, specification, implementation, []),
        ],
        { concurrency: policy.reviewConcurrency },
      );
      const findings = reviews.flatMap((review) =>
        "findings" in review ? review.findings : [],
      );
      emit({ type: "reviews.completed", revision: revisions, findings });
      const gate = yield* operation("quality-gate", revisions, (identity) =>
        attempt(
          identity,
          policy.gateTimeoutMs,
          (signal) => deps.gates.evaluate(revisions, signal),
          classifyResult,
        ).pipe(Effect.flatMap(fromResult)),
      );
      emit({ type: "gate.completed", revision: revisions, result: gate });
      feedback = [
        ...findings,
        ...gate.checks
          .filter((check) => !check.passed)
          .map((check): Finding => ({
            severity: "major",
            message: `Quality gate failed: ${check.name}`,
          })),
      ];
      const blocking = feedback.filter(
        (finding) =>
          finding.severity === "blocker" || finding.severity === "major",
      );
      if (!blocking.length)
        return stop({
          status: "ready",
          artifact: "synthetic-patch",
          requiresHumanReview: true,
        });
      if (revisions === policy.maxRevisions)
        return stop({
          status: "escalated",
          reason: "revision_limit",
          findings: blocking,
        });
      yield* ensureLive;
      revisions++;
      emit({
        type: "revision.started",
        revision: revisions,
        findings: feedback,
      });
    }
  });
  const cancellation = Effect.callback<never, PrimaryOutcome>((resume) => {
    const cancel = () =>
      resume(Effect.fail(stop({ status: "cancelled", reason: "human" })));
    if (human.aborted) cancel();
    else human.addEventListener("abort", cancel, { once: true });
    return Effect.sync(() => human.removeEventListener("abort", cancel));
  });
  const overall = Effect.sleep(Math.max(0, deadline - deps.clock.now())).pipe(
    Effect.flatMap(() =>
      Effect.fail(
        stop({ status: "timeout", stage: "workflow", operationId: null }),
      ),
    ),
  );
  emit({ type: "workflow.started" });
  const program = Effect.scoped(
    Effect.gen(function* () {
      // Register before acquisition so a late successful transfer is still owned by the scope.
      yield* Effect.acquireRelease(Effect.void, () => cleanup);
      yield* Effect.raceFirst(
        workflow,
        Effect.raceFirst(cancellation, overall),
      ).pipe(
        Effect.catch((outcome) => Effect.succeed(stop(outcome))),
        Effect.catchCause(() =>
          Effect.sync(() =>
            stop({ status: "failed", failure: unexpected("acquire") }),
          ),
        ),
      );
    }),
  ).pipe(
    Effect.provide(Layer.succeed(Services, deps)),
    Effect.provideService(EffectClock.Clock, bridgeClock(deps.clock)),
  );
  await Effect.runPromise(program);
  const retained = primary!;
  const outcome: TerminalOutcome = cleanupFailure
    ? { status: "cleanup_failed", failure: cleanupFailure, primary: retained }
    : retained;
  if (outcome.status === "ready") emit({ type: "delivery.ready" });
  emit({ type: "workflow.terminal", outcome });
  return { outcome, revisions, usage: summarizeUsage(samples) };
};

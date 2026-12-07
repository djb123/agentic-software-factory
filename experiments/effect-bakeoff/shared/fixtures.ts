import type {
  AgentExecution,
  AgentRequest,
  AgentResponse,
  AgentRole,
  ApprovedIssue,
  Clock,
  Dependencies,
  ExecutionEvent,
  Failure,
  Lease,
  QualityGateResult,
  Result,
  Stage,
  TokenUsage,
} from "./contracts.js";
import { validation } from "./validation.js";
import { FixtureTrace } from "./trace.js";

export const syntheticIssue: ApprovedIssue = {
  kind: "approved-synthetic-issue",
  id: "synthetic-11",
  title: "Prepare a synthetic patch",
  acceptanceCriteria: ["Return the synthetic patch for human review"],
};
export const knownUsage: TokenUsage = { input: 10, cachedInput: 2, output: 3 };
export const unavailableUsage: TokenUsage = {
  input: null,
  cachedInput: null,
  output: null,
};
export function syntheticResponse(role: AgentRole): AgentResponse {
  if (role === "specification")
    return {
      role,
      summary: "Synthetic specification",
      acceptanceCriteria: ["Synthetic criterion"],
    };
  if (role === "builder")
    return {
      role,
      summary: "Synthetic implementation",
      artifact: "synthetic-patch",
    };
  return { role, summary: "Synthetic review", findings: [] };
}
export function syntheticFailure(
  stage: Stage,
  code: "transient" | "permanent" | "cleanup_failed" = "permanent",
): Failure {
  return {
    code,
    stage,
    retryable: code === "transient",
    message: `Synthetic ${code} at ${stage}; inspect the injected fixture.`,
  };
}
const aborted = (): DOMException =>
  new DOMException("Synthetic cancellation", "AbortError");

/** Virtual monotonic clock. Advancing time never runs a candidate's orchestration. */
export class ManualClock implements Clock {
  private time = 0;
  private serial = 0;
  private sleepers = new Map<number, { at: number; finish(): void }>();
  now(): number {
    return this.time;
  }
  get pending(): number {
    return this.sleepers.size;
  }
  get next(): number | null {
    return this.sleepers.size
      ? Math.min(...[...this.sleepers.values()].map((s) => s.at))
      : null;
  }
  sleep(ms: number, signal: AbortSignal): Promise<void> {
    if (!Number.isFinite(ms) || ms < 0)
      return Promise.reject(new Error("Invalid clock delay"));
    if (signal.aborted) return Promise.reject(aborted());
    return new Promise((resolve, reject) => {
      const id = ++this.serial;
      const clear = (): void => {
        this.sleepers.delete(id);
        signal.removeEventListener("abort", cancel);
      };
      const cancel = (): void => {
        clear();
        reject(aborted());
      };
      this.sleepers.set(id, {
        at: this.time + ms,
        finish: () => {
          clear();
          resolve();
        },
      });
      signal.addEventListener("abort", cancel, { once: true });
    });
  }
  advanceTo(at: number): void {
    if (!Number.isFinite(at) || at < this.time)
      throw new Error("Clock must advance monotonically");
    this.time = at;
    for (const sleeper of [...this.sleepers.values()])
      if (sleeper.at <= at) sleeper.finish();
  }
}

/** Explicit synchronization, including abort listener removal on every path. */
export class Barrier {
  private opened = false;
  private waiters = new Set<() => void>();
  get pending(): number {
    return this.waiters.size;
  }
  open(): void {
    this.opened = true;
    for (const finish of [...this.waiters]) finish();
  }
  wait(signal: AbortSignal): Promise<void> {
    if (signal.aborted) return Promise.reject(aborted());
    if (this.opened) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const clear = (): void => {
        this.waiters.delete(finish);
        signal.removeEventListener("abort", cancel);
      };
      const finish = (): void => {
        clear();
        resolve();
      };
      const cancel = (): void => {
        clear();
        reject(aborted());
      };
      this.waiters.add(finish);
      signal.addEventListener("abort", cancel, { once: true });
    });
  }
}

/** Independent arrival synchronization for each revision; retries reuse its opened barrier. */
export class ReviewBarriers {
  private revisions = new Map<number, Barrier>();
  forRevision(revision: number): Barrier {
    let barrier = this.revisions.get(revision);
    if (!barrier) {
      barrier = new Barrier();
      this.revisions.set(revision, barrier);
    }
    return barrier;
  }
  openReady(): void {
    for (const barrier of this.revisions.values())
      if (barrier.pending === 2) barrier.open();
  }
  openAll(): void {
    for (const barrier of this.revisions.values()) barrier.open();
  }
  get pending(): number {
    return [...this.revisions.values()].reduce((sum, b) => sum + b.pending, 0);
  }
}
export type Step<T> = (
  | { kind: "value"; value: T }
  | { kind: "failure"; failure: Failure }
  | { kind: "throw" }
) & { delayMs?: number; barrier?: Barrier };
export type AgentStep = Step<unknown> & { usage?: TokenUsage };
export interface FixturePlan {
  agents?: Partial<Record<AgentRole, readonly AgentStep[]>>;
  acquire?: readonly Step<Lease>[];
  release?: readonly Step<void>[];
  gates?: readonly Step<QualityGateResult>[];
  /** Hold review calls until the test driver explicitly opens the barrier. */
  reviewBarrier?: Barrier;
  reviewBarriers?: ReviewBarriers;
}
export interface Observation {
  index: number;
  at: number;
  kind:
    | "invoked"
    | "settled"
    | "cancelled"
    | "acquire"
    | "acquired"
    | "release"
    | "released"
    | "gate"
    | "gate.settled";
  request?: AgentRequest;
  leaseId?: string;
  usage?: TokenUsage;
  executionStatus?: AgentExecution["status"] | "threw";
  execution?: AgentExecution;
  gateResult?: Result<QualityGateResult>;
}
export interface FixtureRig {
  trace: FixtureTrace;
  dependencies: Dependencies;
  clock: ManualClock;
  events: ExecutionEvent[];
  observations: Observation[];
  active: number;
  activeReviews: number;
  maxActive: number;
  maxReviews: number;
  owned: Set<string>;
  count(role: AgentRole): number;
}

async function executeStep<T>(
  step: Step<T>,
  clock: Clock,
  signal: AbortSignal,
): Promise<Result<T>> {
  if (signal.aborted) throw aborted();
  if (step.barrier) await step.barrier.wait(signal);
  if (step.delayMs !== undefined) await clock.sleep(step.delayMs, signal);
  if (signal.aborted) throw aborted();
  if (step.kind === "throw")
    throw new Error(
      "UNTRUSTED_SYNTHETIC_EXCEPTION: sanitize at candidate boundary",
    );
  return step.kind === "failure"
    ? { ok: false, failure: step.failure }
    : { ok: true, value: step.value };
}

/** Scripts supply outcomes only: no retry, timeout, revision, cancellation or release policy. */
export function createFixtureRig(plan: FixturePlan = {}): FixtureRig {
  const clock = new ManualClock();
  const trace = new FixtureTrace(clock);
  const observations: Observation[] = [];
  const events: ExecutionEvent[] = [];
  const cursors: Record<AgentRole, number> = {
    specification: 0,
    builder: 0,
    "code-review": 0,
    qa: 0,
  };
  let acquisitions = 0,
    releases = 0,
    gates = 0;
  const observe = (value: Omit<Observation, "index" | "at">): void => {
    observations.push({
      ...value,
      index: observations.length,
      at: clock.now(),
    });
  };
  const rig: FixtureRig = {
    trace,
    clock,
    observations,
    events,
    active: 0,
    activeReviews: 0,
    maxActive: 0,
    maxReviews: 0,
    owned: new Set(),
    count: (role) => cursors[role],
    dependencies: {
      clock,
      validation: trace.validation(validation),
      emit: (event) => {
        trace.emit(event);
        events.push(structuredClone(event));
      },
      agents: {
        execute(request, signal): Promise<AgentExecution> {
          return trace.service(
            request.role,
            request.revision,
            request.attempt,
            signal,
            async () => {
              const index = cursors[request.role]++;
              const step: AgentStep = plan.agents?.[request.role]?.[index] ?? {
                kind: "value",
                value: syntheticResponse(request.role),
              };
              const review =
                request.role === "code-review" || request.role === "qa";
              observe({ kind: "invoked", request: structuredClone(request) });
              rig.active++;
              if (review) rig.activeReviews++;
              rig.maxActive = Math.max(rig.maxActive, rig.active);
              rig.maxReviews = Math.max(rig.maxReviews, rig.activeReviews);
              let execution: AgentExecution | undefined;
              try {
                if (review && plan.reviewBarrier)
                  await plan.reviewBarrier.wait(signal);
                if (review && plan.reviewBarriers)
                  await plan.reviewBarriers
                    .forRevision(request.revision)
                    .wait(signal);
                const result = await executeStep(step, clock, signal);
                const usage = step.usage ?? knownUsage;
                execution = result.ok
                  ? { status: "response", response: result.value, usage }
                  : { status: "failed", failure: result.failure, usage };
                return execution;
              } catch (error) {
                if (signal.aborted) {
                  observe({ kind: "cancelled", request });
                  execution = { status: "cancelled", usage: unavailableUsage };
                  return execution;
                }
                throw error;
              } finally {
                rig.active--;
                if (review) rig.activeReviews--;
                observe({
                  kind: "settled",
                  request,
                  usage: execution?.usage ?? unavailableUsage,
                  executionStatus: execution?.status ?? "threw",
                  ...(execution
                    ? { execution: structuredClone(execution) }
                    : {}),
                });
              }
            },
            request,
          );
        },
      },
      resources: {
        acquire(signal) {
          const attempt = ++acquisitions;
          return trace.service("acquire", 0, attempt, signal, async () => {
            observe({ kind: "acquire" });
            const step = plan.acquire?.[attempt - 1] ?? {
              kind: "value",
              value: { id: "synthetic-lease" },
            };
            const result = await executeStep(step, clock, signal);
            if (result.ok) {
              rig.owned.add(result.value.id);
              observe({ kind: "acquired", leaseId: result.value.id });
            }
            return result;
          });
        },
        release(lease, signal) {
          const attempt = ++releases;
          return trace.service("cleanup", 0, attempt, signal, async () => {
            observe({ kind: "release", leaseId: lease.id });
            if (!rig.owned.has(lease.id))
              throw new Error("Release without ownership or duplicate release");
            const step = plan.release?.[attempt - 1] ?? {
              kind: "value",
              value: undefined,
            };
            const result = await executeStep(step, clock, signal);
            if (result.ok) {
              rig.owned.delete(lease.id);
              observe({ kind: "released", leaseId: lease.id });
            }
            return result;
          });
        },
      },
      gates: {
        evaluate(revision, signal) {
          const attempt =
            trace.calls.filter(
              (c) => c.stage === "quality-gate" && c.revision === revision,
            ).length + 1;
          return trace.service(
            "quality-gate",
            revision,
            attempt,
            signal,
            async () => {
              observe({ kind: "gate" });
              const index = gates++;
              const step = plan.gates?.[index] ?? {
                kind: "value",
                value: { checks: [{ name: "synthetic-check", passed: true }] },
              };
              const result = await executeStep(step, clock, signal);
              observe({
                kind: "gate.settled",
                gateResult: structuredClone(result),
              });
              return result;
            },
          );
        },
      },
    },
  };
  return rig;
}

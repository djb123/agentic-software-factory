import type {
  AgentExecution,
  AgentRequest,
  AgentRole,
  Clock,
  ExecutionEvent,
  Result,
  Stage,
  ValidationService,
} from "./contracts.js";

export type ServiceResult = AgentExecution | Result<unknown>;
export interface ServiceCall {
  id: number;
  stage: Stage;
  revision: number;
  attempt: number;
  request: AgentRequest | null;
  startedAt: number;
  startedOrder: number;
  settledAt: number | null;
  settledOrder: number | null;
  abortedAt: number | null;
  abortedOrder: number | null;
  status: "pending" | "response" | "success" | "failed" | "cancelled" | "threw";
  result: ServiceResult | null;
  signal: AbortSignal;
  initiallyAborted: boolean;
  primaryStopAt: number | null;
}
export interface ValidationCall {
  kind: "issue" | "response";
  role: AgentRole | null;
  input: unknown;
  result: Result<unknown>;
  at: number;
  order: number;
}
export interface Emission {
  event: ExecutionEvent;
  at: number;
  order: number;
}

/** Fixture observations only. Never schedules, retries, times out or stops a workflow. */
export class FixtureTrace {
  private serial = 0;
  readonly calls: ServiceCall[] = [];
  readonly validations: ValidationCall[] = [];
  readonly emissions: Emission[] = [];
  humanCancellation: { at: number; order: number } | null = null;
  private clock: Clock;
  constructor(clock: Clock) {
    this.clock = clock;
  }

  emit(event: ExecutionEvent): void {
    this.emissions.push({
      event: structuredClone(event),
      at: this.clock.now(),
      order: this.serial++,
    });
  }

  cancelByHuman(): void {
    this.humanCancellation ??= { at: this.clock.now(), order: this.serial++ };
  }

  validation(service: ValidationService): ValidationService {
    const record = <T>(
      kind: ValidationCall["kind"],
      role: AgentRole | null,
      input: unknown,
      result: Result<T>,
    ): Result<T> => {
      this.validations.push({
        kind,
        role,
        input: structuredClone(input),
        result: structuredClone(result),
        at: this.clock.now(),
        order: this.serial++,
      });
      return result;
    };
    return {
      issue: (input) => record("issue", null, input, service.issue(input)),
      response: (role, input) =>
        record("response", role, input, service.response(role, input)),
    };
  }

  async service<T extends ServiceResult>(
    stage: Stage,
    revision: number,
    attempt: number,
    signal: AbortSignal,
    action: () => Promise<T>,
    request: AgentRequest | null = null,
  ): Promise<T> {
    const call: ServiceCall = {
      id: this.calls.length,
      stage,
      revision,
      attempt,
      request: structuredClone(request),
      startedAt: this.clock.now(),
      startedOrder: this.serial++,
      settledAt: null,
      settledOrder: null,
      abortedAt: null,
      abortedOrder: null,
      status: "pending",
      result: null,
      signal,
      initiallyAborted: signal.aborted,
      primaryStopAt:
        this.emissions.find((e) => e.event.type === "workflow.stopping")?.at ??
        null,
    };
    this.calls.push(call);
    const abort = (): void => {
      call.abortedAt = this.clock.now();
      call.abortedOrder = this.serial++;
    };
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    try {
      const result = await action();
      call.result = structuredClone(result);
      call.status =
        "status" in result ? result.status : result.ok ? "success" : "failed";
      return result;
    } catch (error) {
      call.status = signal.aborted ? "cancelled" : "threw";
      throw error;
    } finally {
      call.settledAt = this.clock.now();
      call.settledOrder = this.serial++;
      signal.removeEventListener("abort", abort);
    }
  }
}

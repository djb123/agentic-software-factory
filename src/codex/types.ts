/** All event strings and validated response values remain untrusted content. */
export interface TokenUsage {
  inputTokens: number;
  cachedInputTokens?: number;
  outputTokens: number;
}

export type ExecutionEvent =
  | { type: "thread.started"; threadId: string }
  | { type: "turn.started" }
  | { type: "turn.completed"; usage?: TokenUsage }
  | { type: "turn.failed" | "error"; message: string }
  | {
      type: "item.started" | "item.updated" | "item.completed";
      item:
        | { id: string; type: "agent_message"; text: string }
        | {
            id: string;
            type: "command_execution";
            command: string;
            status: "in_progress" | "completed" | "failed";
            exitCode?: number | null;
            output?: string;
          }
        | { id: string; type: "unknown"; originalType: string };
    }
  | { type: "unknown"; originalType: string };

export interface ExecutionMetrics {
  threadId?: string;
  usage?: TokenUsage;
  exitCode: number | null;
  terminationSignal: NodeJS.Signals | null;
  durationMs: number;
  /** Bounded in memory; never automatically written to disk. */
  events: ExecutionEvent[];
}

export type ExecutionResult = ExecutionMetrics &
  (
    | { status: "success"; response: unknown }
    | {
        status: "failed" | "timeout" | "cancelled" | "invalid_response";
        failure: { code: string; message: string };
      }
  );

export interface ExecuteOptions {
  prompt: string;
  /** Caller authorizes this directory. cwd is not a filesystem sandbox. */
  workingDirectory: string;
  /** Trusted application-owned draft-07 JSON Schema, never agent supplied. */
  outputSchema: Record<string, unknown>;
  timeoutMs: number;
  signal?: AbortSignal;
  /** Trusted executable path. No shell or arbitrary CLI flags are accepted. */
  executable?: string;
}

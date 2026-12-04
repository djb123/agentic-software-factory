import { TextDecoder } from "node:util";
import type { ExecutionEvent, TokenUsage } from "./types.js";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(value: unknown): string {
  if (typeof value !== "string") throw new Error("Invalid event string field.");
  return value;
}

function count(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new Error("Invalid event token count.");
  }
  return value as number;
}

function usage(value: unknown): TokenUsage {
  if (!isRecord(value)) throw new Error("Invalid event usage.");
  return {
    inputTokens: count(value.input_tokens),
    outputTokens: count(value.output_tokens),
    ...(value.cached_input_tokens === undefined
      ? {}
      : { cachedInputTokens: count(value.cached_input_tokens) }),
  };
}

export function parseEvent(value: unknown): ExecutionEvent {
  if (!isRecord(value)) throw new Error("Invalid event object.");
  const type = requireString(value.type);
  switch (type) {
    case "thread.started":
      return { type, threadId: requireString(value.thread_id) };
    case "turn.started":
      return { type };
    case "turn.completed":
      return {
        type,
        ...(value.usage === undefined || value.usage === null
          ? {}
          : { usage: usage(value.usage) }),
      };
    case "turn.failed":
      if (!isRecord(value.error)) throw new Error("Invalid failure event.");
      return { type, message: requireString(value.error.message) };
    case "error":
      return { type, message: requireString(value.message) };
    case "item.started":
    case "item.updated":
    case "item.completed": {
      const item = value.item;
      if (!isRecord(item)) throw new Error("Invalid event item.");
      const id = requireString(item.id);
      const itemType = requireString(item.type);
      if (itemType === "agent_message") {
        return {
          type,
          item: { id, type: itemType, text: requireString(item.text) },
        };
      }
      if (itemType !== "command_execution") {
        return { type, item: { id, type: "unknown", originalType: itemType } };
      }
      const status = item.status;
      if (
        status !== "in_progress" &&
        status !== "completed" &&
        status !== "failed"
      ) {
        throw new Error("Invalid command status.");
      }
      if (
        item.exit_code !== undefined &&
        item.exit_code !== null &&
        !Number.isSafeInteger(item.exit_code)
      ) {
        throw new Error("Invalid command exit code.");
      }
      return {
        type,
        item: {
          id,
          type: itemType,
          command: requireString(item.command),
          status,
          ...(item.exit_code === undefined
            ? {}
            : { exitCode: item.exit_code as number | null }),
          ...(item.aggregated_output === undefined
            ? {}
            : { output: requireString(item.aggregated_output) }),
        },
      };
    }
    default:
      return { type: "unknown", originalType: type };
  }
}

/** UTF-8 decoding and JSON record boundaries are independent of pipe chunks. */
export class EventStream {
  private readonly decoder = new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  });
  private pending = "";

  private readonly consume: (event: ExecutionEvent) => void;

  constructor(consume: (event: ExecutionEvent) => void) {
    this.consume = consume;
  }

  push(chunk: Buffer): void {
    this.accept(this.decoder.decode(chunk, { stream: true }));
  }

  finish(): void {
    this.accept(this.decoder.decode());
    if (this.pending.trim()) this.emit(this.pending);
    this.pending = "";
  }

  private accept(text: string): void {
    this.pending += text;
    let newline: number;
    while ((newline = this.pending.indexOf("\n")) !== -1) {
      const record = this.pending.slice(0, newline);
      this.pending = this.pending.slice(newline + 1);
      if (record.trim()) this.emit(record);
    }
    if (Buffer.byteLength(this.pending) > 65_536) {
      throw new Error("Event record exceeds limit.");
    }
  }

  private emit(record: string): void {
    if (Buffer.byteLength(record) > 65_536)
      throw new Error("Event record exceeds limit.");
    this.consume(parseEvent(JSON.parse(record) as unknown));
  }
}

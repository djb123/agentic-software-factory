import { addAbortSignal } from "node:stream";
import type { Readable } from "node:stream";
import { hasFields, isNonnegativeInteger } from "../domain/boundary.js";
import type { InteractionEvent } from "./controller.js";

const inputByteLimit = 32_768;
const lineByteLimit = 4096;
const eventLimit = 48;
export const inputTimeoutMs = 5000;

export class InputError extends Error {}

async function* inputChunks(input: Readable, signal: AbortSignal) {
  let bytes = 0;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  for await (const chunk of addAbortSignal(
    signal,
    input,
  ) as AsyncIterable<Buffer>) {
    bytes += chunk.byteLength;
    if (bytes > inputByteLimit)
      throw new InputError(`Input exceeds ${inputByteLimit} bytes.`);
    yield decodeUtf8(decoder, chunk);
  }
  yield decodeUtf8(decoder);
}

function decodeUtf8(decoder: TextDecoder, chunk?: Buffer) {
  try {
    return decoder.decode(chunk, { stream: chunk !== undefined });
  } catch {
    throw new InputError("Input must be valid UTF-8.");
  }
}

export async function readScript(input: Readable, signal: AbortSignal) {
  let source = "";
  for await (const chunk of inputChunks(input, signal)) source += chunk;
  if (!source.trim())
    throw new InputError("Pass a version 1 JSON script on stdin.");
  let decoded: unknown;
  try {
    decoded = JSON.parse(source);
  } catch {
    throw new InputError("Malformed JSON script; check the documented schema.");
  }
  if (
    !hasFields(decoded, ["schemaVersion", "events"]) ||
    decoded.schemaVersion !== 1 ||
    !Array.isArray(decoded.events) ||
    decoded.events.length > eventLimit
  ) {
    throw new InputError(
      `Expected schemaVersion 1 and at most ${eventLimit} events.`,
    );
  }
  return (decoded.events as unknown[]).map((event): InteractionEvent => {
    if (
      !hasFields(event, ["expectedRevision", "elapsedMs", "action"]) ||
      !isNonnegativeInteger(event.expectedRevision) ||
      !isNonnegativeInteger(event.elapsedMs)
    ) {
      throw new InputError(
        "Each event requires expectedRevision, elapsedMs and action.",
      );
    }
    return {
      expectedRevision: event.expectedRevision,
      elapsedMs: event.elapsedMs,
      action: event.action,
    };
  });
}

// Canonical terminal input already handles line editing. Never interpret a partial
// line on EOF as a protected decision. The byte-bounded reader also works in tests.
export async function* readLines(input: Readable, signal: AbortSignal) {
  let pending = "";
  for await (const chunk of inputChunks(input, signal)) {
    const lines = (pending + chunk).split("\n");
    pending = lines.pop() ?? "";
    for (const line of lines) {
      if (Buffer.byteLength(line) > lineByteLimit)
        throw new InputError(`Line exceeds ${lineByteLimit} bytes.`);
      yield line;
    }
    if (Buffer.byteLength(pending) > lineByteLimit)
      throw new InputError(`Line exceeds ${lineByteLimit} bytes.`);
  }
}

export function parseLine(line: string) {
  const [type, questionId, ...words] = line.trim().split(/\s+/u);
  // Capture the text after the first two words without changing internal spacing.
  const value = line.trim().match(/^\S+\s+\S+\s+(.+)$/u)?.[1];
  switch (type) {
    case "answer":
      return words.length === 1
        ? { type, questionId, answer: { kind: "option", optionId: words[0] } }
        : null;
    case "say":
      return value
        ? {
            type: "answer" as const,
            questionId,
            answer: { kind: "text", text: value },
          }
        : null;
    case "defer":
      return questionId
        ? { type, questionId, ...(value ? { reason: value } : {}) }
        : null;
    case "discuss":
    case "revisit":
      return questionId && words.length === 0 ? { type, questionId } : null;
    case "refresh":
      return questionId && words.length === 0
        ? { type: "begin-proposal", proposal: { kind: "refresh", questionId } }
        : null;
    case "draft":
      return questionId === undefined
        ? { type: "begin-proposal", proposal: { kind: "draft" } }
        : null;
    case "respond":
    case "status":
    case "review":
    case "approve":
    case "authorize":
    case "publish":
    case "verify":
    case "cancel":
      return questionId === undefined ? { type } : null;
    default:
      return null;
  }
}

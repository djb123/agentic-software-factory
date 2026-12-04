import { expect, test } from "vitest";
import { EventStream, parseEvent } from "../src/codex/events.js";
import type { ExecutionEvent } from "../src/codex/types.js";

test("incrementally parses every possible split including multibyte UTF-8, CRLF and final record", () => {
  const text =
    '\n{"type":"thread.started","thread_id":"one"}\r\n' +
    '{"type":"item.completed","item":{"type":"agent_message","id":"a","text":"café 🐟"}}\n' +
    '{"type":"turn.completed"}';
  const bytes = Buffer.from(text);
  for (let split = 0; split <= bytes.length; split++) {
    const events: ExecutionEvent[] = [];
    const stream = new EventStream((event) => events.push(event));
    stream.push(bytes.subarray(0, split));
    if (split >= text.indexOf("\r\n") + 2)
      expect(events.length).toBeGreaterThan(0);
    stream.push(bytes.subarray(split));
    stream.finish();
    expect(events).toEqual([
      { type: "thread.started", threadId: "one" },
      {
        type: "item.completed",
        item: { type: "agent_message", id: "a", text: "café 🐟" },
      },
      { type: "turn.completed" },
    ]);
  }
});

test("unknown event and item variants tolerate forward-compatible fields", () => {
  expect(parseEvent({ type: "future", secret: "discarded" })).toEqual({
    type: "unknown",
    originalType: "future",
  });
  expect(
    parseEvent({ type: "item.updated", item: { type: "future", id: "a" } }),
  ).toMatchObject({ item: { type: "unknown", originalType: "future" } });
});

test.each([
  null,
  [],
  {},
  { type: 7 },
  { type: "thread.started", thread_id: 1 },
  { type: "item.completed", item: null },
  {
    type: "item.completed",
    item: { id: "1", type: "agent_message", text: false },
  },
  {
    type: "item.started",
    item: { id: "1", type: "command_execution", command: "x", status: "bad" },
  },
  {
    type: "item.completed",
    item: {
      id: "1",
      type: "command_execution",
      command: "x",
      status: "completed",
      exit_code: "zero",
    },
  },
  { type: "turn.failed", error: {} },
  { type: "error", message: false },
  { type: "turn.completed", usage: {} },
  { type: "turn.completed", usage: { input_tokens: -1, output_tokens: 1 } },
  {
    type: "turn.completed",
    usage: { input_tokens: 1, output_tokens: 1, cached_input_tokens: 0.5 },
  },
])("rejects malformed recognized events: %j", (event) => {
  expect(() => parseEvent(event)).toThrow();
});

test("rejects malformed JSON and oversized records with or without newline", () => {
  for (const value of [
    "bad\n",
    '"x"\n',
    "x".repeat(65_537),
    "x".repeat(65_537) + "\n",
  ]) {
    expect(() => new EventStream(() => {}).push(Buffer.from(value))).toThrow();
  }
});

test.each([
  { invalid: [0x80] }, // Lone continuation byte.
  { invalid: [0xc0, 0xaf] }, // Overlong sequence.
  { invalid: [0xed, 0xa0, 0x80] }, // UTF-8 encoding of a surrogate.
  { invalid: [0xe2, 0x28, 0xa1] }, // Invalid continuation byte.
])("rejects malformed UTF-8 at every stream split: %j", ({ invalid }) => {
  const bytes = Buffer.concat([
    Buffer.from('{"type":"thread.started","thread_id":"'),
    Buffer.from(invalid),
    Buffer.from('"}\n'),
  ]);
  for (let split = 0; split <= bytes.length; split++) {
    const stream = new EventStream(() => {});
    expect(() => {
      stream.push(bytes.subarray(0, split));
      stream.push(bytes.subarray(split));
      stream.finish();
    }).toThrow(TypeError);
  }
});

test("rejects an incomplete UTF-8 sequence when the stream ends", () => {
  const stream = new EventStream(() => {});
  stream.push(Buffer.from([0xe2, 0x82]));
  expect(() => stream.finish()).toThrow(TypeError);
});

test("accepts a deliberately encoded Unicode replacement character", () => {
  const events: ExecutionEvent[] = [];
  const stream = new EventStream((event) => events.push(event));
  stream.push(Buffer.from('{"type":"thread.started","thread_id":"\uFFFD"}\n'));
  stream.finish();
  expect(events).toEqual([{ type: "thread.started", threadId: "\uFFFD" }]);
});

#!/usr/bin/env node
// Deterministic child process: no credentials, Codex binary, network or model calls.
import { spawn } from "node:child_process";
import { readFile, symlink, writeFile } from "node:fs/promises";

const args = process.argv.slice(2);
const pathFor = (flag: string): string => {
  const value = args[args.indexOf(flag) + 1];
  if (!value) throw new Error("Missing fixture argument.");
  return value;
};
if (
  pathFor("--sandbox") !== "read-only" ||
  pathFor("--ask-for-approval") !== "never" ||
  !args.includes("--ephemeral") ||
  !args.includes("--ignore-user-config") ||
  process.env.OPENAI_API_KEY ||
  process.env.CODEX_API_KEY ||
  process.env.SPIKE_SECRET
) {
  process.exit(90);
}
JSON.parse(await readFile(pathFor("--output-schema"), "utf8"));
let mode = "";
for await (const chunk of process.stdin) mode += String(chunk);
const responsePath = pathFor("--output-last-message");
await writeFile("artifact-path.txt", responsePath);
const emit = (value: unknown): void => {
  process.stdout.write(JSON.stringify(value) + "\n");
};
const complete = (withUsage = true): void =>
  emit({
    type: "turn.completed",
    ...(withUsage
      ? {
          usage: { input_tokens: 12, cached_input_tokens: 3, output_tokens: 4 },
        }
      : {}),
  });

if (mode === "nonzero") {
  process.stderr.write("SENSITIVE diagnostic text, never include in errors\n");
  process.exit(7);
}
if (mode === "timeout" || mode === "tree" || mode === "parent-exits") {
  process.on("SIGTERM", () => {});
  if (mode !== "timeout") {
    const child = spawn(
      process.execPath,
      [
        "-e",
        'process.on("SIGTERM", () => {}); process.stdout.write("ready"); setInterval(() => {}, 1000);',
      ],
      { stdio: ["ignore", "pipe", "ignore"] },
    );
    await new Promise<void>((resolve) =>
      child.stdout.once("data", () => resolve()),
    );
    await writeFile("pids.json", JSON.stringify([process.pid, child.pid]));
  } else {
    await writeFile("pids.json", JSON.stringify([process.pid]));
  }
  if (mode === "parent-exits") {
    await writeFile(responsePath, '{"answer":"fixture"}');
    complete();
    process.exit(0);
  }
  setInterval(() => {}, 1000);
} else if (mode === "flood") {
  const record =
    JSON.stringify({
      type: "item.completed",
      item: { id: "flood", type: "agent_message", text: "x".repeat(60_000) },
    }) + "\n";
  process.stdout.write(record.repeat(19));
} else if (mode === "stderr-flood") {
  process.stderr.write("x".repeat(1_100_000));
} else if (mode === "malformed") {
  process.stdout.write('{"type":\n');
} else if (mode === "invalid-utf8") {
  process.stdout.write(
    Buffer.concat([
      Buffer.from('{"type":"thread.started","thread_id":"'),
      Buffer.from([0x80]),
      Buffer.from('"}\n'),
    ]),
  );
} else if (mode === "bad-event") {
  emit({ type: "thread.started", thread_id: 42 });
} else if (mode === "too-many-events") {
  process.stdout.write(
    (JSON.stringify({ type: "future.event" }) + "\n").repeat(2049),
  );
} else {
  emit({ type: "thread.started", thread_id: "synthetic-thread" });
  emit({ type: "turn.started" });
  emit({ type: "future.event", ignored: "untrusted" });
  emit({
    type: "item.started",
    item: {
      id: "cmd1",
      type: "command_execution",
      command: "synthetic command",
      status: "in_progress",
    },
  });
  emit({
    type: "item.completed",
    item: {
      id: "cmd1",
      type: "command_execution",
      command: "synthetic command",
      status: "completed",
      exit_code: 0,
      aggregated_output: "synthetic output",
    },
  });
  emit({
    type: "item.completed",
    item: {
      id: "msg1",
      type: "agent_message",
      text: "untrusted fixture message",
    },
  });
  if (mode === "failed-turn")
    emit({ type: "turn.failed", error: { message: "SENSITIVE agent error" } });
  if (mode === "error-event")
    emit({ type: "error", message: "SENSITIVE agent error" });
  if (mode === "symlink") {
    await writeFile("valid-response.json", '{"answer":"fixture"}');
    await symlink(process.cwd() + "/valid-response.json", responsePath);
  } else if (mode !== "missing") {
    await writeFile(
      responsePath,
      mode === "invalid-json"
        ? "not JSON"
        : mode === "invalid-schema"
          ? '{"answer":17}'
          : mode === "extra-property"
            ? '{"answer":"fixture","extra":true}'
            : mode === "oversized"
              ? JSON.stringify({ answer: "x".repeat(65_536) })
              : '{"answer":"fixture"}',
    );
  }
  if (mode === "truncated-event") process.stdout.write('{"type":');
  else if (mode !== "no-completion") complete(mode !== "no-usage");
  process.stderr.write("Separate unstructured diagnostic\n");
}

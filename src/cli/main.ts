#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import manifest from "../../package.json" with { type: "json" };
import { factoryName } from "../index.js";
import { openInteraction } from "./controller.js";
import type { InteractionResult } from "./controller.js";
import { fixtures, scenario, sessionLimits } from "./fixtures.js";
import type { FixtureId } from "./fixtures.js";
import {
  InputError,
  inputTimeoutMs,
  parseLine,
  readLines,
  readScript,
} from "./input.js";
import {
  doctor,
  doctorText,
  machineLine,
  machineResult,
  sessionStatus,
  terminalCommands,
  terminalHeader,
  terminalResult,
  terminalStatus,
  welcome,
} from "./presentation.js";

const { stdin, stdout, stderr } = process;
const { version } = manifest;

class UsageError extends Error {}

function parseInvocation(args: string[]) {
  const { positionals, values, tokens } = parseArgs({
    args,
    allowPositionals: true,
    tokens: true,
    options: {
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
      headless: { type: "boolean" },
      json: { type: "boolean" },
    },
  });
  const [command, issue] = positionals;
  const flags = tokens.filter(({ kind }) => kind === "option");
  if (positionals.length === 0 && flags.length === 0)
    return { kind: "help" } as const;
  if (positionals.length === 0 && flags.length === 1) {
    if (values.help) return { kind: "help" } as const;
    if (values.version) return { kind: "version" } as const;
  }
  if (
    command === "doctor" &&
    positionals.length === 1 &&
    flags.length === Number(Boolean(values.json))
  ) {
    return { kind: "doctor", json: Boolean(values.json) } as const;
  }
  if (flags.length === Number(Boolean(values.headless))) {
    if (command === "discover" && positionals.length === 1) {
      return {
        kind: "session",
        fixture: "idea",
        headless: Boolean(values.headless),
      } as const;
    }
    if (command === "refine" && positionals.length === 2) {
      const fixture = fixtures.find((id) => id !== "idea" && id === issue);
      if (!fixture)
        throw new UsageError(
          "Unsupported fixture issue. Use 42 or 42@r1; no live lookup is available.",
        );
      return {
        kind: "session",
        fixture,
        headless: Boolean(values.headless),
      } as const;
    }
  }
  throw new UsageError(
    "Unknown command or invalid arguments. See factory --help.",
  );
}

function out(value: string) {
  stdout.write(value + "\n");
}

function error(value: string) {
  stderr.write("Factory simulation: " + value + "\n");
}

async function headless(fixture: FixtureId, cancelled: AbortSignal) {
  if (stdin.isTTY)
    throw new UsageError(
      "--headless requires a JSON script piped or redirected to stdin.",
    );
  const deadline = AbortSignal.timeout(inputTimeoutMs);
  let events;
  try {
    events = await readScript(stdin, AbortSignal.any([deadline, cancelled]));
  } catch (cause) {
    if (cancelled.aborted) {
      error("Input cancelled.");
      return 130;
    }
    if (deadline.aborted)
      throw new InputError(
        "Timed out waiting for the complete stdin script (5 seconds).",
      );
    throw cause;
  }

  const controller = openInteraction(scenario(fixture));
  out(
    machineLine({
      type: "opened",
      fixture,
      view: sessionStatus(controller.read(0)),
    }),
  );
  let exitCode = 0;
  for (const [index, event] of events.entries()) {
    const result = controller.perform(event);
    out(
      machineLine({
        type: "result",
        index,
        ok: !result.blocker,
        ...machineResult(result),
      }),
    );
    if (result.view.review === "cancelled") return 130;
    if (result.blocker) exitCode = 1;
  }
  return exitCode;
}

async function interactive(fixture: FixtureId, cancelled: AbortSignal) {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new UsageError(
      "Interactive discovery needs a terminal. Use --headless with a JSON script on stdin.",
    );
  }

  const start = performance.now();
  const elapsedMs = () => Math.floor(performance.now() - start);
  const deadline = AbortSignal.timeout(sessionLimits.maxDurationMs + 1);
  const controller = openInteraction(scenario(fixture, randomUUID()));
  let view = controller.read(0);

  function perform(action: unknown): InteractionResult {
    const result = controller.perform({
      expectedRevision: view.expected.revision,
      elapsedMs: elapsedMs(),
      action,
    });
    view = result.view;
    return result;
  }

  function render(result: InteractionResult) {
    if (result.blocker)
      error(`${result.blocker.code}: ${result.blocker.nextAction}`);
    const content = terminalResult(result);
    if (content) out(content);
  }

  out(terminalHeader(view));
  out(terminalStatus(view));
  stdout.write("\nfactory> ");
  try {
    for await (const line of readLines(
      stdin,
      AbortSignal.any([deadline, cancelled]),
    )) {
      const action = parseLine(line);
      if (line.trim() === "help") {
        out(terminalCommands);
      } else if (action) {
        let result = perform(action);
        if (action.type === "begin-proposal" && !result.blocker) {
          result = perform({ type: "respond" });
        }
        render(result);
        if (view.review === "cancelled") {
          out("Cancelled simulation.");
          return 130;
        }
        if (result.snapshot) return 0;
        if (
          result.blocker?.code === "reconciliation-required" ||
          result.blocker?.code === "write-conflict"
        )
          return 1;
        if (!result.preview && !result.discussion && !result.recorded)
          out(terminalStatus(view));
      } else if (line.trim()) {
        error("Invalid input. Type help for command syntax.");
      }
      stdout.write("\nfactory> ");
    }
  } catch (cause) {
    if (deadline.aborted && !cancelled.aborted) {
      error("Session time limit reached. Start a fresh simulation.");
      return 1;
    }
    if (!cancelled.aborted) throw cause;
  }
  perform({ type: "cancel" });
  out("\nCancelled simulation (input closed or interrupted).");
  return 130;
}

async function main(args: string[]) {
  let invocation;
  try {
    invocation = parseInvocation(args);
  } catch (cause) {
    error(
      cause instanceof UsageError
        ? cause.message
        : "Unknown or malformed flag. See factory --help.",
    );
    return 2;
  }

  if (invocation.kind === "help") {
    out(welcome(factoryName, version));
    return 0;
  }
  if (invocation.kind === "version") {
    out(`factory ${version} (simulation only)`);
    return 0;
  }
  if (invocation.kind === "doctor") {
    const report = doctor(version, process.versions.node);
    out(
      invocation.json
        ? machineLine({ type: "doctor", ...report })
        : doctorText(report),
    );
    return report.runtime.compatible ? 0 : 1;
  }

  const cancellation = new AbortController();
  const interrupt = () => cancellation.abort();
  process.once("SIGINT", interrupt);
  try {
    return invocation.headless
      ? await headless(invocation.fixture, cancellation.signal)
      : await interactive(invocation.fixture, cancellation.signal);
  } catch (cause) {
    if (cause instanceof UsageError || cause instanceof InputError) {
      error(cause.message);
      return 2;
    }
    error(
      "The local simulation could not run. Try factory doctor; no live action was taken.",
    );
    return 1;
  } finally {
    process.removeListener("SIGINT", interrupt);
  }
}

process.exitCode = await main(process.argv.slice(2));

#!/usr/bin/env node
import { parseArgs } from "node:util";
import manifest from "../../package.json" with { type: "json" };
import { factoryName } from "../index.js";
import { openInteraction } from "./controller.js";
import { fixtures, scenario } from "./fixtures.js";
import type { FixtureId } from "./fixtures.js";
import { InputError, inputTimeoutMs, readScript } from "./input.js";
import {
  doctor,
  doctorText,
  machineLine,
  machineResult,
  sessionStatus,
  welcome,
} from "./presentation.js";
import { replayEvents } from "./replay.js";
import { intakePreview, runDemo } from "./terminal.js";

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
  const [command, selector] = positionals;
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
  if (command === "ui" && positionals.length === 1 && flags.length === 0)
    return { kind: "ui" } as const;
  if (flags.length === Number(Boolean(values.headless))) {
    if (command === "discover" && positionals.length === 1) {
      return values.headless
        ? ({ kind: "replay", fixture: "idea" } as const)
        : ({ kind: "discover" } as const);
    }
    if (command === "refine" && positionals.length === 2) {
      if (!values.headless) return { kind: "refine" } as const;
      const fixture = fixtures.find((id) => id !== "idea" && id === selector);
      if (!fixture)
        throw new UsageError(
          "This legacy replay only accepts the samples 42 and 42@r1. No live lookup is available.",
        );
      return { kind: "replay", fixture } as const;
    }
    if (command === "demo" && positionals.length <= 2) {
      const fixture = fixtures.find((id) => id === selector);
      if (values.headless) {
        if (!fixture)
          throw new UsageError("Choose a demo for replay: idea, 42, or 42@r1.");
        return { kind: "replay", fixture } as const;
      }
      if (selector === undefined || fixture)
        return { kind: "demo", fixture } as const;
      throw new UsageError("Unknown sample. Run factory demo to see the menu.");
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
  return replayEvents(events, controller.perform, (result, index) => {
    out(
      machineLine({
        type: "result",
        index,
        ok: !result.blocker,
        ...machineResult(result),
      }),
    );
  });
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
  if (invocation.kind === "ui") {
    try {
      const { launchControlRoom } = await import("../control-room/launch.js");
      return await launchControlRoom();
    } catch {
      stderr.write(
        "Factory Control Room: Could not start the launcher. Run npm run build and retry from a private terminal.\n",
      );
      return 1;
    }
  }
  if (invocation.kind === "refine") {
    out(
      "Live issue access is not enabled. No issue was looked up or changed.\nTry factory demo to refine a sample issue.",
    );
    return 3;
  }

  const cancellation = new AbortController();
  const interrupt = () => cancellation.abort();
  process.once("SIGINT", interrupt);
  try {
    if (invocation.kind === "replay")
      return await headless(invocation.fixture, cancellation.signal);
    if (!stdin.isTTY || !stdout.isTTY)
      throw new UsageError(
        invocation.kind === "discover"
          ? "The idea preview needs a terminal. For scripted examples, use factory demo idea --headless with JSON on stdin."
          : "The demo menu and guided sessions need a terminal. Use --headless with a demo selector and a JSON script on stdin.",
      );
    return invocation.kind === "discover"
      ? await intakePreview(cancellation.signal)
      : await runDemo(invocation.fixture, cancellation.signal);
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

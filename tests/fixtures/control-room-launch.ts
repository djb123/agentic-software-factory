import { spawn } from "node:child_process";
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

export const root = new URL("../../", import.meta.url);
export const cli = new URL("dist/cli/main.js", root);
const harness = fileURLToPath(new URL("control-room-pty.py", import.meta.url));
export const running = new Set<ChildProcessWithoutNullStreams>();

export function start(installation = cli, extraHook = "", background = false) {
  // Replace only the desktop handoff in these automated foreground runs. The
  // real CLI, private terminal, TCP listener, and built adapter are unchanged.
  const loader = `
    import { registerHooks } from 'node:module';
    import { Server } from 'node:net';
    ${extraHook}
    registerHooks({
      load(url, context, next) {
        if (!url.endsWith('/dist/control-room/open-browser.js')) return next(url, context);
        return {
          format: 'module', shortCircuit: true,
          source: "export async function openBrowser(origin) { const shell = await fetch(origin); process.stderr.write('test-open:' + shell.status + '\\\\n'); }"
        };
      }
    });`;
  const child = spawn(
    "python3",
    [
      harness,
      ...(background ? ["--background"] : []),
      process.execPath,
      "--import",
      "data:text/javascript," + encodeURIComponent(loader),
      fileURLToPath(installation),
      "ui",
    ],
    {
      cwd: fileURLToPath(new URL("tests/", root)),
      env: {
        PATH: process.env.PATH ?? "/usr/bin:/bin",
        FACTORY_CONTROL_ROOM_ORIGIN: "invalid",
        FACTORY_CONTROL_ROOM_BODY_SIZE_LIMIT: "invalid",
        FACTORY_CONTROL_ROOM_PROTOCOL_HEADER: "x-alternate",
        ORIGIN: "invalid",
      },
    },
  );
  running.add(child);
  let terminal = "";
  let diagnostic = "";
  child.stdout.setEncoding("utf8").on("data", (data: string) => {
    terminal += data;
  });
  child.stderr.setEncoding("utf8").on("data", (data: string) => {
    diagnostic += data;
  });
  const closed = once(child, "close");
  void closed.then(
    () => running.delete(child),
    () => running.delete(child),
  );

  async function until<T>(read: () => T | undefined) {
    for (let count = 0; count < 160; count++) {
      const found = read();
      if (found !== undefined) return found;
      if (child.exitCode !== null) break;
      await delay(20);
    }
    throw new Error("Expected Control Room terminal event did not arrive");
  }
  const codes = () =>
    [
      ...terminal.matchAll(
        /while running\.\r?\n([0-9a-f]{8}(?:-[0-9a-f]{8}){3})/gu,
      ),
    ].map((match) => match[1]);
  return {
    child,
    closed,
    address: () =>
      until(() => /http:\/\/127\.0\.0\.1:\d+/u.exec(terminal)?.[0]),
    code: (index = 0) => until(() => codes()[index]),
    opener: () => until(() => /test-open:(\d+)/u.exec(diagnostic)?.[1]),
    diagnostics: () => diagnostic.replace(/^test-child:\d+\n/mu, ""),
    terminal: () => terminal,
    pid: () =>
      until(
        () => Number(/test-child:(\d+)/u.exec(diagnostic)?.[1]) || undefined,
      ),
  };
}

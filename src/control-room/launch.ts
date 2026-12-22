import { get } from "node:http";
import type { Server } from "node:http";
import { hash, inspectBuild, loadHandler } from "./build.js";
import { controlRoomHttp } from "./http.js";
import type { PageHandler } from "./http.js";
import { openBrowser } from "./open-browser.js";
import { pairingState } from "./pairing.js";
import type { ControlRoomState } from "./protocol.js";
import { privateTerminal } from "./terminal.js";

const startupMs = 5000;
const messages = {
  runtime: "Use Node.js 24 LTS and try factory ui again.",
  build:
    "Control Room build missing or stale. Run npm run build from this checkout, then retry.",
  terminal: "Start factory ui in a private foreground interactive terminal.",
  bind: "Could not bind the loopback listener. Retry factory ui from your terminal.",
  ready:
    "The built Control Room did not become ready. Run npm run build and retry.",
  failed:
    "The Control Room stopped after a local error. Retry factory ui from your terminal.",
};

function error(message: string) {
  process.stderr.write("Factory Control Room: " + message + "\n");
  return 1;
}

function listen(server: Server, signal: AbortSignal) {
  return new Promise<number>((resolve, reject) => {
    const clean = () => {
      server.off("listening", bound);
      server.off("error", fail);
      signal.removeEventListener("abort", fail);
    };
    const fail = () => {
      clean();
      reject(new Error());
    };
    const bound = () => {
      clean();
      const address = server.address();
      if (
        address &&
        typeof address !== "string" &&
        address.address === "127.0.0.1"
      ) {
        resolve(address.port);
      } else {
        reject(new Error());
      }
    };
    server.once("error", fail);
    server.once("listening", bound);
    signal.addEventListener("abort", fail, { once: true });
    server.listen({ host: "127.0.0.1", port: 0 });
  });
}

function verifyShell(url: string, expectedHash: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const fail = () => reject(new Error());
    const request = get(url, { agent: false, signal }, (response) => {
      const bytes: Buffer[] = [];
      let received = 0;
      if (
        response.statusCode !== 200 ||
        !response.headers["content-type"]?.startsWith("text/html")
      ) {
        response.destroy();
        fail();
        return;
      }
      response.on("data", (chunk: Buffer) => {
        received += chunk.length;
        if (received > 256 * 1024) {
          response.destroy();
          fail();
        } else {
          bytes.push(chunk);
        }
      });
      response.once("error", fail);
      response.once("end", () => {
        if (hash(Buffer.concat(bytes, received)) === expectedHash) resolve();
        else fail();
      });
    });
    request.once("error", fail);
  });
}

export async function launchControlRoom() {
  if (!process.versions.node.startsWith("24.")) return error(messages.runtime);
  let built;
  try {
    built = await inspectBuild();
  } catch {
    return error(messages.build);
  }

  const shutdown = new AbortController();
  const pairing = pairingState(() => performance.now());
  let lifetime: NodeJS.Timeout | undefined;
  let display: NodeJS.Timeout | undefined;
  let opened: Promise<void> | undefined;
  let code = 0;
  let failure: string | undefined;
  let expired = false;
  let isReady = false;
  function stop(exit: number, why?: string) {
    if (shutdown.signal.aborted) return;
    code = exit;
    failure = why;
    pairing.revoke();
    shutdown.abort();
  }

  function expireLaunch() {
    if (shutdown.signal.aborted) return;
    expired = true;
    stop(0);
  }

  function reissue() {
    if (!isReady || shutdown.signal.aborted) return;
    const fresh = pairing.reissue();
    if (!fresh) return expireLaunch();
    clearTimeout(display);
    try {
      terminal.showCode(fresh);
      display = setTimeout(clearCode, 120_000);
    } catch {
      stop(1, messages.failed);
    }
  }

  let terminal: ReturnType<typeof privateTerminal>;
  try {
    terminal = privateTerminal(
      (line) => {
        if (line === "pair") reissue();
      },
      () => stop(130),
      () => stop(129),
    );
  } catch {
    return error(messages.terminal);
  }

  function clearCode() {
    try {
      terminal.clearCode();
    } catch {
      stop(1, messages.failed);
    }
  }

  function scheduleExpiry() {
    clearTimeout(lifetime);
    const remaining = Math.ceil(pairing.millisecondsLeft());
    if (remaining) lifetime = setTimeout(scheduleExpiry, remaining);
    else expireLaunch();
  }

  const state: Omit<ControlRoomState, "timing"> = {
    schemaVersion: 1,
    simulation: true,
    version: 0,
    readiness: {
      runtime: process.versions.node,
      launcher: "ready",
      uiBuild: "matched",
      terminal: "interactive",
      fixtures: "cli-only",
      integrations: "unavailable",
      credentials: "unchecked",
    },
    current: null,
    previous: null,
    activity: [],
    receipts: [],
  };

  let handle: PageHandler | undefined;
  const http = controlRoomHttp(
    {
      ...built,
      handle(req, res) {
        if (!handle) {
          res.statusCode = 503;
          res.end();
          return;
        }
        return handle(req, res);
      },
    },
    pairing,
    state,
    () => stop(1, messages.failed),
    () => {
      clearTimeout(display);
      clearCode();
      scheduleExpiry();
    },
  );
  const startup = AbortSignal.any([
    AbortSignal.timeout(startupMs),
    shutdown.signal,
  ]);
  const signalCodes = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 } as const;
  const signals = Object.entries(signalCodes).map(([signal, exit]) => {
    const listener = () => stop(exit);
    process.on(signal, listener);
    return { signal, listener };
  });
  const onFatal = () => stop(1, messages.failed);
  const originalError = console.error;
  // Adapter-node catches and logs raw errors internally. This process is
  // dedicated to the launcher; route those diagnostics through its stop path.
  console.error = onFatal;
  process.on("uncaughtException", onFatal);
  process.on("unhandledRejection", onFatal);
  http.server.on("error", () =>
    stop(1, isReady ? messages.failed : messages.bind),
  );

  try {
    let port: number | undefined;
    try {
      port = await listen(http.server, startup);
      const origin = http.bindAuthority(port);
      handle = await importBeforeDeadline(origin, startup);
      startup.throwIfAborted();
      await verifyShell(origin, built.shellHash, startup);
      startup.throwIfAborted();
      pairing.ready();
      http.markReady();
      isReady = true;
      scheduleExpiry();
      terminal.instructions(origin);
      reissue();
      opened = openBrowser(origin, shutdown.signal);
    } catch {
      stop(1, port === undefined ? messages.bind : messages.ready);
    }
    if (!shutdown.signal.aborted)
      await new Promise<void>((resolve) => {
        shutdown.signal.addEventListener("abort", () => resolve(), {
          once: true,
        });
      });
  } finally {
    pairing.revoke();
    clearTimeout(lifetime);
    clearTimeout(display);
    try {
      terminal.close();
    } catch {
      if (!failure && !code) {
        code = 1;
        failure = messages.failed;
      }
    }
    await Promise.all([http.stop(), opened]);
    for (const { signal, listener } of signals) process.off(signal, listener);
    process.off("uncaughtException", onFatal);
    process.off("unhandledRejection", onFatal);
    console.error = originalError;
  }

  if (failure) error(failure);
  else if (expired)
    process.stderr.write(
      "Factory Control Room: Session expired. Run factory ui to start again.\n",
    );
  return code;
}

async function importBeforeDeadline(origin: string, signal: AbortSignal) {
  signal.throwIfAborted();
  let cancel: (() => void) | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    cancel = () => reject(new Error());
    signal.addEventListener("abort", cancel, { once: true });
  });
  try {
    return await Promise.race([loadHandler(origin), deadline]);
  } finally {
    if (cancel) signal.removeEventListener("abort", cancel);
  }
}

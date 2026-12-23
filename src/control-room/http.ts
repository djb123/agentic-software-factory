import { decodeCommand } from "./discovery.js";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Socket } from "node:net";
import type { PairingState } from "./pairing.js";
import type { ControlRoomState } from "./protocol.js";

const headerLimit = 8 * 1024;
const headerCount = 32;
const commandLimit = 32 * 1024;
const bodyLimit = 1024;
const replyLimit = 256 * 1024;
const maxConnections = 16;
const requestTime = 5000;
const keepAliveTime = 2000;
const shutdownTime = 2000;
const securityHeaders = {
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};
const denyPolicy =
  "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

export type PageHandler = (
  req: IncomingMessage,
  res: ServerResponse,
) => void | Promise<void>;

interface BuiltShell {
  assets: ReadonlySet<string>;
  policy: string;
  handle: PageHandler;
}

class Rejection extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function header(req: IncomingMessage, name: string) {
  const values = req.headersDistinct[name];
  if (values && values.length !== 1) throw new Rejection(400, "invalid-header");
  return values?.[0];
}

function json(res: ServerResponse, status: number, value: object) {
  const body = JSON.stringify(value);
  if (Buffer.byteLength(body) > replyLimit) {
    json(res, 503, { code: "detail-unavailable" });
    return;
  }
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(body);
}

async function readBody(req: IncomingMessage, limit = bodyLimit) {
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const parts: Buffer[] = [];
  let received = 0;
  // On rejection we close the response/socket; do not let iterator cleanup
  // destroy the socket before the bounded error response can be sent.
  for await (const part of req.iterator({
    destroyOnReturn: false,
  }) as AsyncIterable<Buffer>) {
    received += part.length;
    if (received > limit) throw new Rejection(413, "body-too-large");
    parts.push(part);
  }
  if (req.rawTrailers.length > 0 || !req.complete)
    throw new Rejection(400, "invalid-framing");
  let body: string;
  try {
    body = decoder.decode(Buffer.concat(parts, received));
  } catch {
    throw new Rejection(400, "invalid-json-body");
  }
  return body;
}

function expectedGeneration(body: string) {
  const value =
    /^[\t\n\r ]*\{[\t\n\r ]*"expectedIdleGeneration"[\t\n\r ]*:[\t\n\r ]*(0|[1-9][0-9]*)[\t\n\r ]*\}[\t\n\r ]*$/u.exec(
      body,
    )?.[1];
  if (!value || !Number.isSafeInteger(Number(value)))
    throw new Rejection(400, "invalid-activity-body");
  return Number(value);
}

function pairCode(body: string) {
  // This route has exactly one shallow field. Check shape before parsing to
  // reject duplicate keys and nested values without accepting parser ambiguity.
  const value =
    /^[\t\n\r ]*\{[\t\n\r ]*"code"[\t\n\r ]*:[\t\n\r ]*("(?:[^"\\]|\\.)*")[\t\n\r ]*\}[\t\n\r ]*$/u.exec(
      body,
    )?.[1];
  if (!value) throw new Rejection(400, "invalid-pair-body");
  try {
    return JSON.parse(value) as string;
  } catch {
    throw new Rejection(400, "invalid-pair-body");
  }
}

function rejectActivity(
  res: ServerResponse,
  result: { status: 401 | 409 } | { status: 429; retryMs: number },
): never {
  if (result.status === 429)
    res.setHeader("Retry-After", Math.ceil(result.retryMs / 1000));
  throw new Rejection(result.status, "activity-denied");
}

function route(
  req: IncomingMessage,
  authority: string,
  assets: ReadonlySet<string>,
) {
  if (
    !authority ||
    req.socket.remoteAddress !== "127.0.0.1" ||
    req.httpVersion !== "1.1" ||
    req.rawHeaders.length > 2 * headerCount
  )
    throw new Rejection(403, "request-denied");
  if (
    header(req, "host") !== authority ||
    Object.keys(req.headersDistinct).some(
      (name) =>
        name.startsWith("x-forwarded-") ||
        /^(?:forwarded|x-forwarded|x-host|x-original-host|x-http-method(?:-override)?|x-method-override|x-http-methodoverride|x-original-url|x-rewrite-url|upgrade)$/u.test(
          name,
        ),
    )
  )
    throw new Rejection(403, "request-denied");
  const origin = header(req, "origin");
  if (origin !== undefined && origin !== `http://${authority}`)
    throw new Rejection(403, "origin-denied");

  const path = req.url ?? "";
  const shell = path === "/";
  const asset = assets.has(path);
  const pair = path === "/api/v1/pair";
  const activity = path === "/api/v1/activity";
  const commands = path === "/api/v1/commands";
  const post = pair || activity || commands;
  const state = path === "/api/v1/state";
  if (!shell && !asset && !post && !state)
    throw new Rejection(404, "route-unavailable");
  if (
    post
      ? req.method !== "POST"
      : req.method !== "GET" && (state || req.method !== "HEAD")
  )
    throw new Rejection(405, "method-denied");

  const length = header(req, "content-length");
  const transfer = header(req, "transfer-encoding");
  if (
    header(req, "trailer") !== undefined ||
    header(req, "content-encoding") !== undefined ||
    (transfer !== undefined &&
      (transfer.toLowerCase() !== "chunked" || length !== undefined)) ||
    (length !== undefined && !/^(?:0|[1-9][0-9]*)$/u.test(length)) ||
    (!post &&
      (transfer !== undefined || (length !== undefined && length !== "0")))
  )
    throw new Rejection(400, "invalid-framing");
  if (post || state) {
    const site = header(req, "sec-fetch-site");
    if (
      (site !== undefined && site !== "same-origin") ||
      (post && origin === undefined)
    )
      throw new Rejection(403, "origin-denied");
  }
  if (post) {
    if (
      !/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/iu.test(
        header(req, "content-type") ?? "",
      )
    )
      throw new Rejection(415, "json-required");
    if (
      length !== undefined &&
      Number(length) > (commands ? commandLimit : bodyLimit)
    )
      throw new Rejection(413, "body-too-large");
  }
  if (commands) return "commands";
  return activity
    ? "activity"
    : pair
      ? "pair"
      : state
        ? "state"
        : shell
          ? "shell"
          : "asset";
}

export function controlRoomHttp(
  built: BuiltShell,
  pairing: PairingState,
  state: Omit<ControlRoomState, "timing">,
  fatal: () => void,
  paired: () => void,
) {
  let authority = "";
  let ready = false;
  let stopping = false;
  const sockets = new Set<Socket>();
  const active = new Set<Socket>();
  const idle = new Set<Socket>();
  const deadlines = new Map<Socket, { clock: NodeJS.Timeout; at: number }>();

  const server = createServer({
    maxHeaderSize: headerLimit,
    headersTimeout: requestTime,
    requestTimeout: requestTime,
    keepAliveTimeout: keepAliveTime,
    keepAliveTimeoutBuffer: 0,
    connectionsCheckingInterval: 500,
    requireHostHeader: true,
  });
  // Node otherwise silently truncates its parsed header list rather than
  // rejecting. The parser byte bound and explicit raw field count still apply.
  server.maxHeadersCount = 0;
  server.maxConnections = maxConnections;

  function clearDeadline(socket: Socket) {
    clearTimeout(deadlines.get(socket)?.clock);
    deadlines.delete(socket);
  }

  function deadline(socket: Socket, duration: number) {
    clearDeadline(socket);
    deadlines.set(socket, {
      clock: setTimeout(() => socket.destroy(), duration).unref(),
      at: performance.now() + duration,
    });
  }

  server.prependListener("connection", (socket) => {
    sockets.add(socket);
    deadline(socket, requestTime);
    socket.prependListener("data", () => {
      if (idle.delete(socket)) deadline(socket, requestTime);
    });
    socket.once("close", () => {
      sockets.delete(socket);
      active.delete(socket);
      idle.delete(socket);
      clearDeadline(socket);
    });
  });

  for (const event of ["clientError", "upgrade", "connect"] as const) {
    if (event === "clientError")
      server.on(event, (_error, socket) => socket.destroy());
    else server.on(event, (_req, socket) => socket.destroy());
  }
  server.on("checkContinue", (req) => req.socket.destroy());
  server.on("checkExpectation", (req) => req.socket.destroy());

  function overdue(socket: Socket) {
    return performance.now() >= (deadlines.get(socket)?.at ?? 0);
  }

  async function respond(req: IncomingMessage, res: ServerResponse) {
    const socket = req.socket;
    for (const [name, value] of Object.entries(securityHeaders))
      res.setHeader(name, value);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Security-Policy", denyPolicy);
    if (active.has(socket) || overdue(socket)) {
      socket.destroy();
      return;
    }
    active.add(socket);
    res.once("finish", () => {
      active.delete(socket);
      if (stopping) socket.end();
      else {
        idle.add(socket);
        deadline(socket, keepAliveTime);
      }
    });

    try {
      const target = route(req, authority, built.assets);
      if (
        stopping ||
        (ready &&
          target !== "state" &&
          target !== "commands" &&
          target !== "activity" &&
          !pairing.millisecondsLeft())
      ) {
        if (target === "state" || target === "activity")
          throw new Rejection(401, "pairing-required");
        throw new Rejection(503, "launch-stopping");
      }
      if (target === "shell" || target === "asset") {
        res.setHeader("Content-Security-Policy", built.policy);
        if (target === "asset")
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        // Avoid adapter conditional/partial responses altering the shell check
        // or error caching; all identity and routing checks used raw headers.
        delete req.headers["if-none-match"];
        delete req.headers["if-modified-since"];
        delete req.headers.range;
        protectAdapterErrors(res);
        await built.handle(req, res);
        return;
      }
      if (!ready) throw new Rejection(503, "launch-starting");
      if (target === "activity") {
        const auth = header(req, "authorization");
        const attempt = pairing.beginActivity(auth);
        if (attempt.status !== 200) rejectActivity(res, attempt);
        const expected = expectedGeneration(await readBody(req));
        if (res.destroyed || socket.destroyed || overdue(socket)) {
          socket.destroy();
          return;
        }
        if (stopping) throw new Rejection(401, "pairing-required");
        const result = pairing.renew(auth, expected);
        if (result.status !== 200) rejectActivity(res, result);
        json(res, 200, result.timing);
        return;
      }
      if (target === "pair") {
        const code = pairCode(await readBody(req));
        if (res.destroyed || socket.destroyed) return;
        if (overdue(socket)) {
          socket.destroy();
          return;
        }
        if (stopping || !pairing.millisecondsLeft())
          throw new Rejection(503, "launch-stopping");
        const result = pairing.redeem(code);
        if (!result) throw new Rejection(401, "pairing-rejected");
        paired();
        json(res, 200, result);
        return;
      }
      const auth = header(req, "authorization");
      let command;
      if (target === "commands") {
        if (!pairing.authorizedTiming(auth))
          throw new Rejection(401, "pairing-required");
        command = decodeCommand(await readBody(req, commandLimit));
        if (res.destroyed || socket.destroyed || overdue(socket)) {
          socket.destroy();
          return;
        }
        if (stopping) throw new Rejection(503, "launch-stopping");
        if (!command) throw new Rejection(400, "invalid-command");
      }
      const snapshot = pairing.snapshot(auth, command);
      if (!snapshot) throw new Rejection(401, "pairing-required");
      const projection = { ...state, ...snapshot.state };
      const result = snapshot.result;
      if (!result) json(res, 200, projection);
      else if (result.status !== 200)
        json(res, result.status, {
          code: result.code,
          nextAction: "Refresh state before continuing.",
        });
      else
        json(res, result.status, {
          receipt: result.receipt,
          code: result.code,
          detail: result.detail,
          state: projection,
        });
    } catch (error) {
      if (res.destroyed || socket.destroyed) return;
      if (error instanceof Rejection) {
        res.setHeader("Connection", "close");
        json(res, error.status, { code: error.code });
        return;
      }
      if (req.aborted) return;
      if (!res.headersSent) {
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Content-Security-Policy", denyPolicy);
        json(res, 503, { code: "launch-failure" });
      }
      fatal();
    }
  }

  server.on("request", (req, res) => {
    void respond(req, res);
  });
  return {
    server,
    bindAuthority(port: number) {
      authority = `127.0.0.1:${port}`;
      return `http://${authority}`;
    },
    markReady() {
      ready = true;
    },
    async stop() {
      stopping = true;
      const drained = new Promise<void>((resolve) =>
        server.close(() => resolve()),
      );
      server.closeIdleConnections();
      const force = setTimeout(() => {
        for (const socket of sockets) socket.destroy();
      }, shutdownTime);
      await drained;
      clearTimeout(force);
      for (const socket of sockets) {
        clearDeadline(socket);
        socket.destroy();
      }
    },
  };
}

// The adapter removes pre-set headers on its internal error path. Reapply
// response protections at the write boundary even in that case.
function protectAdapterErrors(res: ServerResponse) {
  const writeHead = res.writeHead;
  res.writeHead = function (
    this: ServerResponse,
    ...args: [status: number, ...rest: unknown[]]
  ) {
    if (args[0] >= 300) {
      for (const [name, value] of Object.entries(securityHeaders))
        this.setHeader(name, value);
      this.setHeader("Cache-Control", "no-store");
      this.setHeader("Content-Security-Policy", denyPolicy);
    }
    return Reflect.apply(writeHead, this, args) as ServerResponse;
  };
}

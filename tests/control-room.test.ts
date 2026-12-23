import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import type { RequestOptions } from "node:http";
import { createRequire } from "node:module";
import { connect } from "node:net";
import { constants, networkInterfaces } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { controlRoomHttp } from "../src/control-room/http.js";
import { pairingState } from "../src/control-room/pairing.js";

import { cli, root, running, start } from "./fixtures/control-room-launch.js";

const buildDir = new URL("dist/control-room/web/", root);
const temporary: string[] = [];
const wrongCode = "00000000-00000000-00000000-00000000";
const localInterface = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .find((address) => address.family === "IPv4" && !address.internal);

afterEach(async () => {
  await Promise.all(
    [...running].map(async (child) => {
      const closed = once(child, "close");
      child.stdin.end();
      await closed;
    }),
  );
  await Promise.all(
    temporary
      .splice(0)
      .map((path) => rm(path, { recursive: true, force: true })),
  );
});

function call(
  origin: string,
  path: string,
  options: RequestOptions = {},
  body?: string | Buffer,
) {
  return new Promise<{
    status: number | undefined;
    headers: Record<string, unknown>;
    text: string;
  }>((resolve, reject) => {
    const url = new URL(origin);
    const req = request(
      {
        hostname: url.hostname,
        port: url.port,
        path,
        agent: false,
        ...options,
      },
      (res) => {
        let text = "";
        res.setEncoding("utf8").on("data", (data: string) => {
          text += data;
        });
        res.once("end", () =>
          resolve({ status: res.statusCode, headers: res.headers, text }),
        );
        res.once("error", reject);
      },
    );
    req.setTimeout(7000, () =>
      req.destroy(new Error("Test request timed out")),
    );
    req.once("error", reject);
    req.end(body);
  });
}

function pair(
  origin: string,
  code: string,
  headers: Record<string, string> = {},
) {
  return call(
    origin,
    "/api/v1/pair",
    {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        ...headers,
      },
    },
    JSON.stringify({ code }),
  );
}

function snapshot(origin: string, bearer: string) {
  return call(origin, "/api/v1/state", {
    headers: { Authorization: `Bearer ${bearer}` },
  });
}

function raw(origin: string, bytes: string) {
  return new Promise<string>((resolve, reject) => {
    const socket = connect(Number(new URL(origin).port), "127.0.0.1", () =>
      socket.write(bytes),
    );
    let response = "";
    socket.setTimeout(7000, () =>
      socket.destroy(new Error("Socket deadline did not close")),
    );
    socket.setEncoding("utf8").on("data", (data: string) => {
      response += data;
    });
    socket.once("close", () => resolve(response));
    socket.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code !== "ECONNRESET") reject(error);
    });
  });
}

describe("pairing expiry and renewal", () => {
  it("consumes the startup code without expiring the paired browser at two minutes", () => {
    let now = 0;
    const pairing = pairingState(() => now);
    pairing.ready();
    const code = pairing.reissue() ?? "";
    now = 1_000;
    const session = pairing.redeem(code);
    expect(session?.expiresInMs).toBe(600_000);
    const authorization = `Bearer ${session?.bearer}`;
    now = 120_001;
    expect(pairing.redeem(code)).toBeUndefined();
    expect(pairing.authorizedTiming(authorization)).toBeDefined();
    now = 601_000;
    expect(pairing.authorizedTiming(authorization)).toBeUndefined();
  });

  it("expires one-use codes and does not renew a launch through reads or reissue", () => {
    let now = 0;
    const pairing = pairingState(() => now);
    pairing.ready();
    const expired = pairing.reissue() ?? "";
    now = 120_000;
    expect(pairing.redeem(expired)).toBeUndefined();
    const code = pairing.reissue() ?? "";
    const session = pairing.redeem(code);
    expect(Boolean(session)).toBe(true);
    expect(pairing.redeem(code)).toBeUndefined();
    now = 719_999;
    expect(pairing.authorizedTiming(`Bearer ${session?.bearer}`)).toBeDefined();
    expect(pairing.reissue()).toBeDefined();
    expect(
      pairing.authorizedTiming(`Bearer ${session?.bearer}`),
    ).toBeUndefined();
    now++;
    expect(pairing.millisecondsLeft()).toBe(0);
  });

  it("never exceeds the absolute lifetime even with successful fresh pairings", () => {
    let now = 0;
    const pairing = pairingState(() => now);
    pairing.ready();
    for (now = 0; now < 3_600_000; now += 540_000) {
      const code = pairing.reissue() ?? "";
      expect(Boolean(pairing.redeem(code))).toBe(true);
    }
    now = 3_590_000;
    const last = pairing.redeem(pairing.reissue() ?? "");
    expect(last?.expiresInMs).toBe(10_000);
    const authorization = `Bearer ${last?.bearer}`;
    expect(pairing.authorizedTiming(authorization)).toEqual({
      schemaVersion: 2,
      cooldownRemainingMs: 60000,
      idleGeneration: 8,
      idleRemainingMs: 600_000,
      absoluteRemainingMs: 10_000,
    });
    now = 3_599_999;
    expect(pairing.authorizedTiming(authorization)).toBeDefined();
    now = 3_600_000;
    expect(pairing.authorizedTiming(authorization)).toBeUndefined();
    expect(pairing.reissue()).toBeUndefined();
  });
});

describe.skipIf(process.platform === "win32")(
  "built foreground Control Room",
  () => {
    it("refuses non-interactive launch and missing or mismatched build output before a URL", async () => {
      const piped = spawnSync(process.execPath, [fileURLToPath(cli), "ui"], {
        encoding: "utf8",
      });
      expect(piped.status).toBe(1);
      expect(piped.stderr).toContain("private foreground interactive terminal");
      expect(piped.stdout).toBe("");

      const scratch = await mkdtemp(
        fileURLToPath(new URL(".cache/control-room-copy-", root)),
      );
      temporary.push(scratch);
      const checkout = pathToFileURL(scratch + "/");
      await cp(
        new URL("package.json", root),
        new URL("package.json", checkout),
      );
      await cp(new URL("dist/", root), new URL("dist/", checkout), {
        recursive: true,
      });
      const installation = new URL("dist/cli/main.js", checkout);
      const manifest = new URL("dist/control-room/web/launch.json", checkout);
      await rm(manifest);
      const missing = start(installation);
      expect((await missing.closed)[0]).toBe(1);
      expect(missing.diagnostics()).toContain("npm run build");
      expect(missing.terminal() === "").toBe(true);

      const valid = JSON.parse(
        await readFile(new URL("launch.json", buildDir), "utf8"),
      ) as { id: string };
      await writeFile(
        manifest,
        JSON.stringify({ ...valid, id: "different-build" }),
      );
      const stale = start(installation);
      expect((await stale.closed)[0]).toBe(1);
      expect(stale.diagnostics()).toContain("missing or stale");
      expect(stale.terminal() === "").toBe(true);

      await rm(new URL("dist/control-room/launch.js", checkout));
      const incomplete = start(installation);
      expect((await incomplete.closed)[0]).toBe(1);
      expect(incomplete.diagnostics()).toBe(
        "Factory Control Room: Could not start the launcher. Run npm run build and retry from a private terminal.\n",
      );
      expect(incomplete.terminal() === "").toBe(true);
    }, 12_000);

    it("reports a bind failure without opening, issuing a code or exposing the raw failure", async () => {
      const launch = start(
        cli,
        `Server.prototype.listen = function () {
      queueMicrotask(() => this.emit('error', Object.assign(new Error('test-bind-detail'), { code: 'EADDRINUSE' })));
      return this;
    };`,
      );
      expect((await launch.closed)[0]).toBe(1);
      expect(launch.diagnostics()).toContain(
        "Could not bind the loopback listener",
      );
      expect(launch.diagnostics()).not.toContain("test-bind-detail");
      expect(launch.terminal() === "").toBe(true);
    });

    it("rejects a background process with a controlling terminal before listening", async () => {
      const launch = start(cli, "", true);
      expect((await launch.closed)[0]).toBe(1);
      expect(launch.diagnostics()).toContain(
        "private foreground interactive terminal",
      );
      expect(launch.terminal() === "").toBe(true);
    });

    it.skipIf(!localInterface)(
      "refuses a connection to its selected port on a non-loopback host interface",
      async () => {
        if (!localInterface)
          throw new Error("No isolated local IPv4 interface");
        const launch = start();
        const origin = await launch.address();
        expect((await call(origin, "/")).status).toBe(200);
        const socket = connect(
          Number(new URL(origin).port),
          localInterface.address,
        );
        socket.setTimeout(1500, () =>
          socket.destroy(new Error("Expected local connection refusal")),
        );
        try {
          await expect(once(socket, "connect")).rejects.toMatchObject({
            code: "ECONNREFUSED",
          });
        } finally {
          socket.destroy();
        }
      },
    );

    it("closes the listener on actual terminal hangup", async () => {
      const launch = start();
      const origin = await launch.address();
      expect(await launch.opener()).toBe("200");
      expect((await call(origin, "/")).status).toBe(200);
      launch.child.kill("SIGUSR1");
      expect((await launch.closed)[0]).toBe(129);
      await expect(call(origin, "/")).rejects.toMatchObject({
        code: "ECONNREFUSED",
      });
    });

    it("releases the listener after abrupt process loss and starts with fresh authority", async () => {
      const launch = start();
      const origin = await launch.address();
      expect(await launch.opener()).toBe("200");
      const accepted = await pair(origin, await launch.code());
      expect(accepted.status).toBe(200);
      const { bearer } = JSON.parse(accepted.text) as { bearer: string };
      process.kill(await launch.pid(), "SIGKILL");
      expect((await launch.closed)[0]).toBe(256 - constants.signals.SIGKILL);
      await expect(call(origin, "/")).rejects.toMatchObject({
        code: "ECONNREFUSED",
      });

      const restarted = start();
      const next = await restarted.address();
      expect((await snapshot(next, bearer)).status).toBe(401);
      expect((await pair(next, await restarted.code())).status).toBe(200);
    });

    it("disposes the terminal stream and descriptor even if mode restoration throws", async () => {
      const launch = start(
        cli,
        `
        import fs from 'node:fs';
        import tty from 'node:tty';
        import { syncBuiltinESMExports } from 'node:module';
        let terminalFd;
        const open = fs.openSync, close = fs.closeSync;
        fs.openSync = (path, ...args) => {
          const fd = open(path, ...args);
          if (path === '/dev/tty') terminalFd = fd;
          return fd;
        };
        fs.closeSync = (fd) => {
          close(fd);
          if (fd === terminalFd) process.stderr.write('test-terminal-fd-closed\\n');
        };
        const mode = tty.ReadStream.prototype.setRawMode;
        const destroy = tty.ReadStream.prototype.destroy;
        tty.ReadStream.prototype.setRawMode = function (enabled) {
          mode.call(this, enabled);
          if (!enabled) throw new Error('test-mode-restore-failure');
          return this;
        };
        tty.ReadStream.prototype.destroy = function (...args) {
          process.stderr.write('test-terminal-stream-destroyed\\n');
          return destroy.apply(this, args);
        };
        syncBuiltinESMExports();
      `,
      );
      const origin = await launch.address();
      expect(await launch.opener()).toBe("200");
      launch.child.stdin.write("\x03");
      expect((await launch.closed)[0]).toBe(130);
      expect(launch.diagnostics()).toContain("test-terminal-stream-destroyed");
      expect(launch.diagnostics()).toContain("test-terminal-fd-closed");
      expect(launch.diagnostics()).not.toContain("test-mode-restore-failure");
      await expect(call(origin, "/")).rejects.toMatchObject({
        code: "ECONNREFUSED",
      });
    });

    it("reports genuine idle expiry and stops the foreground launcher", async () => {
      // Advance only this isolated child's monotonic clock and check its
      // normal expiry callback promptly; the production limits stay fixed.
      const launch = start(
        cli,
        `
        const now = performance.now.bind(performance);
        let offset = 0;
        Object.defineProperty(performance, "now", { value: () => now() + offset });
        process.on("SIGUSR2", () => { offset = 600_001; });
        const schedule = globalThis.setTimeout;
        globalThis.setTimeout = (callback, delay, ...args) =>
          schedule(callback, callback.name === "scheduleExpiry" ? 100 : delay, ...args);
      `,
      );
      const origin = await launch.address();
      const reply = await pair(origin, await launch.code());
      expect(reply.status).toBe(200);
      expect(await launch.opener()).toBe("200");
      process.kill(await launch.pid(), "SIGUSR2");
      expect((await launch.closed)[0]).toBe(0);
      expect(launch.diagnostics()).toContain(
        "Session expired. Run factory ui to start again.",
      );
      await expect(call(origin, "/")).rejects.toThrow();
    });

    it("pairs only after the built shell is ready and revokes immediately on terminal reissue", async () => {
      const launch = start();
      const origin = await launch.address();
      const code = await launch.code();
      expect(await launch.opener()).toBe("200");
      expect(launch.terminal().includes("open that address manually")).toBe(
        true,
      );
      const lines = launch.terminal().split(/\r?\n/u);
      expect(lines.includes(origin) && lines.at(-1) === code).toBe(true);
      expect(lines.some((line) => line.includes("2 minutes from issue"))).toBe(
        true,
      );
      const head = await call(origin, "/", { method: "HEAD" });
      expect(head.status).toBe(200);
      expect(head.text).toBe("");
      const shell = await call(origin, "/");
      expect(shell.status).toBe(200);
      expect(shell.text).toContain("Pair the Control Room");
      expect(shell.text).not.toContain("Local readiness");
      expect(shell.headers["cache-control"]).toBe("no-store");
      expect(shell.headers["content-security-policy"]).toMatch(
        /script-src 'self' 'sha256-/u,
      );
      expect(shell.headers["content-security-policy"]).not.toMatch(
        /unsafe-|https?:/u,
      );
      expect(shell.headers["content-security-policy"]).toContain(
        "frame-ancestors 'none'",
      );
      expect(shell.headers["referrer-policy"]).toBe("no-referrer");

      expect((await pair(origin, code, { Origin: "null" })).status).toBe(403);
      const replies = await Promise.all([
        pair(origin, code),
        pair(origin, code),
      ]);
      expect(replies.map(({ status }) => status).sort()).toEqual([200, 401]);
      const accepted = replies.find(({ status }) => status === 200)!;
      const { bearer } = JSON.parse(accepted.text) as { bearer: string };
      expect(accepted.status).toBe(200);
      expect(accepted.headers["cache-control"]).toBe("no-store");
      expect(accepted.headers["set-cookie"]).toBeUndefined();
      expect((await pair(origin, code)).status).toBe(401);
      expect((await call(origin, "/api/v1/state")).status).toBe(401);
      const authorized = await snapshot(origin, bearer);
      expect(authorized.status).toBe(200);
      expect(authorized.headers["cache-control"]).toBe("no-store");
      expect(accepted.text).not.toContain("idleGeneration");
      expect((await call(origin, "/api/v1/state")).text).not.toContain(
        "timing",
      );
      expect(JSON.parse(authorized.text).timing).toEqual({
        schemaVersion: 2,
        cooldownRemainingMs: expect.any(Number),
        idleGeneration: 1,
        idleRemainingMs: expect.any(Number),
        absoluteRemainingMs: expect.any(Number),
      });
      expect(JSON.parse(authorized.text)).toMatchObject({
        simulation: true,
        current: null,
        previous: null,
        activity: [],
      });

      launch.child.stdin.write("pair\n");
      const replacement = await launch.code(1);
      expect((await snapshot(origin, bearer)).status).toBe(401);
      expect((await pair(origin, replacement)).status).toBe(200);
      expect((await snapshot(origin, bearer)).status).toBe(401);
      expect(
        launch.diagnostics().includes(code) ||
          launch.diagnostics().includes(bearer),
      ).toBe(false);
      expect(
        shell.text.includes(code) ||
          shell.text.includes(bearer) ||
          authorized.text.includes(bearer),
      ).toBe(false);
      launch.child.stdin.write("\x03");
      expect((await launch.closed)[0]).toBe(130);
      await expect(call(origin, "/")).rejects.toThrow();
    }, 12_000);

    it("guards all known assets and rejects unsupported route and request shapes", async () => {
      const launch = start();
      const origin = await launch.address();
      const authority = new URL(origin).host;
      const manifest = JSON.parse(
        await readFile(new URL("launch.json", buildDir), "utf8"),
      ) as { assets: string[] };
      expect(manifest.assets.some((asset) => asset.endsWith(".css"))).toBe(
        true,
      );
      for (const asset of manifest.assets) {
        const served = await call(origin, asset);
        expect(served.status).toBe(200);
        expect(served.headers["cache-control"]).toMatch(/\bimmutable\b/u);
        expect(served.headers["cross-origin-resource-policy"]).toBe(
          "same-origin",
        );
        expect(served.headers["x-content-type-options"]).toBe("nosniff");
        expect(served.text).not.toMatch(
          /sourceMappingURL|SimarUI|factory-control-room-origin|createHash|timingSafeEqual/u,
        );
        expect(
          (
            await call(origin, asset, {
              headers: { Host: "localhost:" + new URL(origin).port },
            })
          ).status,
        ).toBe(403);
        expect(
          (
            await call(origin, asset, {
              headers: { Origin: "http://127.0.0.1:1" },
            })
          ).status,
        ).toBe(403);
      }
      for (const path of [
        "/__data.json",
        "/src/index.ts",
        "/server/handler.js",
        "/?code=invalid",
        "/%2e",
        "/index.html",
        "/_app/version.json",
        "/unknown.js.map",
        origin + "/",
      ]) {
        expect((await call(origin, path)).status).toBe(404);
      }
      expect(
        (
          await call(origin, "/", {
            headers: { "X-Forwarded-Host": authority },
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await call(origin, "/", {
            headers: { "X-HTTP-Method-Override": "POST" },
          })
        ).status,
      ).toBe(403);
      const preflight = await call(origin, "/api/v1/pair", {
        method: "OPTIONS",
        headers: { Origin: origin },
      });
      expect(preflight.status).toBe(405);
      expect(preflight.headers["access-control-allow-origin"]).toBeUndefined();
      expect(
        (
          await call(origin, "/api/v1/state", {
            headers: { "Sec-Fetch-Site": "cross-site" },
          })
        ).status,
      ).toBe(403);
      expect(
        await raw(
          origin,
          `GET / HTTP/1.1\r\nHost: ${authority}\r\nHost: ${authority}\r\nConnection: close\r\n\r\n`,
        ),
      ).toMatch(/^HTTP\/1\.1 400/u);
      expect(
        await raw(origin, "GET / HTTP/1.1\r\nConnection: close\r\n\r\n"),
      ).not.toMatch(/^HTTP\/1\.1 200/u);
      expect(
        await raw(
          origin,
          `GET / HTTP/1.1\r\nHost: ${authority}\r\n${"X-Extra: value\r\n".repeat(32)}Connection: close\r\n\r\n`,
        ),
      ).toMatch(/^HTTP\/1\.1 403/u);
      expect(
        await raw(
          origin,
          `GET / HTTP/1.1\r\nHost: ${authority}\r\nX-Too-Large: ${"x".repeat(8192)}\r\n\r\n`,
        ),
      ).toBe("");
      process.kill(await launch.pid(), "SIGTERM");
      expect((await launch.closed)[0]).toBe(143);
    }, 15_000);

    it("bounds pairing input and attempts and shuts down with a stalled request", async () => {
      const launch = start();
      const origin = await launch.address();
      const authority = new URL(origin).host;
      const code = await launch.code();
      const options = {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
      };
      expect(
        (
          await call(
            origin,
            "/api/v1/pair",
            { ...options, headers: { "Content-Type": "application/json" } },
            "{}",
          )
        ).status,
      ).toBe(403);
      expect(
        (await pair(origin, code, { "Content-Type": "text/plain" })).status,
      ).toBe(415);
      expect(
        (await pair(origin, code, { "Sec-Fetch-Site": "same-site" })).status,
      ).toBe(403);
      expect(
        (
          await call(
            origin,
            "/api/v1/pair",
            options,
            '{"code":"one","code":"two"}',
          )
        ).status,
      ).toBe(400);
      expect(
        (await call(origin, "/api/v1/pair", options, Buffer.from([0xff])))
          .status,
      ).toBe(400);
      expect(
        (
          await call(
            origin,
            "/api/v1/pair",
            options,
            JSON.stringify({ code: "x".repeat(1100) }),
          )
        ).status,
      ).toBe(413);
      for (let attempt = 0; attempt < 5; attempt++) {
        expect((await pair(origin, wrongCode)).status).toBe(401);
      }
      expect((await pair(origin, code)).status).toBe(401);

      const stalled = raw(
        origin,
        `POST /api/v1/pair HTTP/1.1\r\nHost: ${authority}\r\nOrigin: ${origin}\r\nContent-Type: application/json\r\nContent-Length: 32\r\n\r\n{`,
      );
      const beginning = performance.now();
      expect(await stalled).toBe("");
      expect(performance.now() - beginning).toBeLessThan(6000);
      const open = raw(origin, `GET / HTTP/1.1\r\nHost: ${authority}\r\n`);
      await delay(75);
      process.kill(await launch.pid(), "SIGHUP");
      expect((await launch.closed)[0]).toBe(129);
      expect(await open).toBe("");

      const repeat = start();
      const freshOrigin = await repeat.address();
      const freshCode = await repeat.code();
      expect((await pair(freshOrigin, code)).status).toBe(401);
      expect((await pair(freshOrigin, freshCode)).status).toBe(200);
    }, 15_000);

    it("caps simultaneous sockets without queuing a shell request", async () => {
      const launch = start();
      const origin = await launch.address();
      await launch.opener();
      const sockets = Array.from({ length: 16 }, () =>
        connect(Number(new URL(origin).port), "127.0.0.1"),
      );
      try {
        await Promise.all(sockets.map((socket) => once(socket, "connect")));
        // Let the listener accept the incomplete requests without sending a body.
        await delay(50);
        expect(
          await raw(
            origin,
            `GET / HTTP/1.1\r\nHost: ${new URL(origin).host}\r\nConnection: close\r\n\r\n`,
          ),
        ).toBe("");
      } finally {
        for (const socket of sockets) socket.destroy();
      }
      await delay(50);
      expect((await call(origin, "/")).status).toBe(200);
    });

    it("pins standalone Simar CSS bytes", async () => {
      const source = await readFile(
        createRequire(import.meta.url).resolve("simar-ui/css/min"),
      );
      expect(createHash("sha256").update(source).digest("hex")).toBe(
        "a089b9735caf04f99cda284474d17799d80fcfe365b6fc2bdb3cf39a282baaed",
      );
      expect(source.toString()).not.toMatch(/@import\b|url\(/iu);
    });
  },
);

it("gates activity, counts malformed attempts and admits only one concurrent generation", async () => {
  let now = 0;
  const owner = pairingState(() => now);
  owner.ready();
  const auth = "Bearer " + owner.redeem(owner.reissue()!)!.bearer;
  const http = controlRoomHttp(
    { assets: new Set(), policy: "", handle: () => {} },
    owner,
    {
      schemaVersion: 1,
      simulation: true,
      version: 0,
      readiness: {
        runtime: "test",
        launcher: "ready",
        uiBuild: "matched",
        terminal: "interactive",
        fixtures: "local",
        integrations: "unavailable",
        credentials: "unchecked",
      },
      current: null,
      previous: null,
      activity: [],
      receipts: [],
    },
    () => {
      throw new Error("unexpected fatal");
    },
    () => {},
  );
  http.server.listen(0, "127.0.0.1");
  await once(http.server, "listening");
  try {
    const address = http.server.address();
    if (!address || typeof address === "string")
      throw new Error("missing port");
    const origin = http.bindAuthority(address.port);
    http.markReady();
    const send = (
      body = '{"expectedIdleGeneration":1}',
      headers: Record<string, string> = {},
    ) =>
      call(
        origin,
        "/api/v1/activity",
        {
          method: "POST",
          headers: {
            Origin: origin,
            Authorization: auth,
            "Content-Type": "application/json",
            ...headers,
          },
        },
        body,
      );
    expect((await send(undefined, { Origin: "null" })).status).toBe(403);
    expect(
      (await send(undefined, { "Sec-Fetch-Site": "cross-site" })).status,
    ).toBe(403);
    expect((await send(undefined, { Authorization: "" })).status).toBe(401);
    expect((await send(" ".repeat(1025))).status).toBe(413);
    for (const body of [
      '{"expectedIdleGeneration":1,"text":"draft"}',
      '{"expectedIdleGeneration":1,"expectedIdleGeneration":1}',
      '{"expectedIdleGeneration":1.1}',
      '{"expectedIdleGeneration":-1}',
      '{"expectedIdleGeneration":9007199254740992}',
    ]) {
      const reply = await send(body);
      expect(reply.status).toBe(400);
      expect(reply.text).not.toContain("draft");
    }
    expect((await send()).headers["retry-after"]).toBe("60");
    expect((await send()).status).toBe(429);
    now = 60000;
    const replies = await Promise.all([send(), send()]);
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
    const accepted = replies.find((r) => r.status === 200)!;
    expect(accepted.headers["cache-control"]).toBe("no-store");
    expect(JSON.parse(accepted.text)).toEqual(owner.authorizedTiming(auth));
    expect(
      JSON.parse(
        (
          await call(origin, "/api/v1/state", {
            headers: { Authorization: auth },
          })
        ).text,
      ),
    ).toMatchObject({
      version: 0,
      current: null,
      activity: [],
      receipts: [],
      timing: { idleGeneration: 2 },
    });
    owner.reissue();
    expect((await send()).status).toBe(401);
  } finally {
    await http.stop();
  }
});

it("admits only paired, same-origin bounded Discovery commands and reconciles retries", async () => {
  const launch = start();
  const origin = await launch.address();
  const { bearer } = JSON.parse(
    (await pair(origin, await launch.code())).text,
  ) as { bearer: string };
  const path = "/api/v1/commands";
  const body = JSON.stringify({
    requestId: "first",
    expectedVersion: 0,
    sessionId: null,
    expectedRevision: null,
    action: { type: "start-demo", fixtureId: "idea" },
  });
  const send = (payload = body, token = bearer, site = origin) =>
    call(
      origin,
      path,
      {
        method: "POST",
        headers: {
          Origin: site,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
      },
      payload,
    );
  expect((await call(origin, path)).status).toBe(405);
  expect((await send(body, "wrong")).status).toBe(401);
  expect((await send(body, bearer, "null")).status).toBe(403);
  expect((await send(" ".repeat(32769))).status).toBe(413);
  expect((await send("{}")).status).toBe(400);
  const replies = await Promise.all([
    send(),
    send(body.replace("first", "second")),
  ]);
  expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(replies.find((r) => r.status === 409)?.text).not.toContain("timing");
  const replay = await send(
    replies[0]!.status === 200 ? body : body.replace("first", "second"),
  );
  expect(replay.headers["cache-control"]).toBe("no-store");
  expect(JSON.parse(replay.text)).toMatchObject({
    state: {
      version: 1,
      timing: { idleGeneration: 2 },
      current: { fixtureId: "idea", revision: 0 },
    },
  });
});

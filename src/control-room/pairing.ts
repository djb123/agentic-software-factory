import { discoveryOwner } from "./discovery.js";
import type { Command } from "./protocol.js";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { PairReply, SessionTiming } from "./protocol.js";

const minute = 60_000;
const codeLifetime = 2 * minute;
const idleLifetime = 10 * minute;
const launchLifetime = 60 * minute;
const attemptsPerCode = 5;
const codePattern = /^[0-9a-f]{8}(?:-[0-9a-f]{8}){3}$/iu;
const authorizationPattern = /^Bearer ([A-Za-z0-9_-]{43})$/u;

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export function pairingState(now: () => number) {
  let workflow = discoveryOwner();
  let sampleTimer: NodeJS.Timeout | undefined;
  function scheduleSample(at: number) {
    clearTimeout(sampleTimer);
    const sample = workflow.clock(at);
    if (sample)
      sampleTimer = setTimeout(
        () => scheduleSample(now()),
        Math.ceil(sample.remainingMs),
      ).unref();
  }
  let absolute = 0;
  let idle = 0;
  let cooldownEnd = 0;
  let idleGeneration = 0;
  let issued: { digest: Buffer; until: number; remaining: number } | undefined;
  let paired: Buffer | undefined;

  function millisecondsLeft() {
    return Math.max(0, Math.min(absolute, idle) - now());
  }

  let attempts: number[] = [];

  function resetIdle(at: number) {
    idle = at + idleLifetime;
    cooldownEnd = at + minute;
    idleGeneration++;
  }

  function timing(at: number): SessionTiming {
    const sample = workflow.clock(at);
    return {
      schemaVersion: 2,
      ...(sample ? { sample } : {}),
      cooldownRemainingMs: Math.max(0, Math.min(minute, cooldownEnd - at)),
      idleGeneration,
      idleRemainingMs: Math.min(idleLifetime, idle - at),
      absoluteRemainingMs: absolute - at,
    };
  }

  function authorizedAt(authorization: string | undefined) {
    const bearer = authorizationPattern.exec(authorization ?? "")?.[1];
    const at = now();
    if (
      at >= idle ||
      at >= absolute ||
      !paired ||
      !bearer ||
      !timingSafeEqual(digest(bearer), paired)
    )
      return;
    return at;
  }

  function revoke() {
    workflow.clearDisplay();
    attempts = [];
    issued = undefined;
    paired = undefined;
  }

  return {
    ready() {
      const start = now();
      absolute = start + launchLifetime;
      idle = start + idleLifetime;
    },
    millisecondsLeft,
    reissue() {
      revoke();
      if (!millisecondsLeft()) return;
      const code = randomBytes(16)
        .toString("hex")
        .replace(/(.{8})(?=.)/gu, "$1-");
      issued = {
        digest: digest(code),
        until: now() + codeLifetime,
        remaining: attemptsPerCode,
      };
      return code;
    },
    redeem(code: string): PairReply | undefined {
      const at = now();
      if (at >= Math.min(absolute, idle) || !issued || !codePattern.test(code))
        return;
      if (at >= issued.until) {
        issued = undefined;
        return;
      }
      if (!timingSafeEqual(digest(code.toLowerCase()), issued.digest)) {
        if (--issued.remaining === 0) issued = undefined;
        return;
      }
      issued = undefined;
      const bearer = randomBytes(32).toString("base64url");
      paired = digest(bearer);
      resetIdle(at);
      return { bearer, expiresInMs: Math.ceil(Math.min(idle, absolute) - at) };
    },
    snapshot(auth: string | undefined, command?: Command) {
      const at = authorizedAt(auth);
      if (at === undefined) return;
      const result = command ? workflow.execute(command, at) : undefined;
      if (result?.accepted) {
        resetIdle(at);
        scheduleSample(at);
      }
      return { result, state: { ...workflow.state(at), timing: timing(at) } };
    },
    authorizedTiming(authorization: string | undefined) {
      const at = authorizedAt(authorization);
      return at === undefined ? undefined : timing(at);
    },
    // Owner-only hook for a newly accepted command in this same turn.
    // Never exposed as an HTTP operation or called for a receipt replay.
    recordAcceptedCommand(auth: string | undefined) {
      const at = authorizedAt(auth);
      if (at === undefined) return;
      resetIdle(at);
      return timing(at);
    },
    beginActivity(auth: string | undefined) {
      const at = authorizedAt(auth);
      if (at === undefined) return { status: 401 } as const;
      attempts = attempts.filter((time) => time > at - minute);
      if (attempts.length >= 6)
        return {
          status: 429,
          retryMs: Math.min(minute, attempts[0]! + minute - at),
        } as const;
      attempts.push(at);
      return { status: 200 } as const;
    },
    // One synchronous owner turn after body completion. No lock or wait queue.
    renew(auth: string | undefined, expected: number) {
      const at = authorizedAt(auth);
      if (at === undefined) return { status: 401 } as const;
      if (expected !== idleGeneration) return { status: 409 } as const;
      const current = timing(at);
      if (idle >= absolute) return { status: 200, timing: current } as const;
      if (current.cooldownRemainingMs > 0)
        return { status: 429, retryMs: current.cooldownRemainingMs } as const;
      resetIdle(at);
      return { status: 200, timing: timing(at) } as const;
    },
    revoke() {
      revoke();
      clearTimeout(sampleTimer);
      workflow = discoveryOwner();
      absolute = idle = 0;
    },
  };
}

export type PairingState = ReturnType<typeof pairingState>;

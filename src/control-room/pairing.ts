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
  let absolute = 0;
  let idle = 0;
  let idleGeneration = 0;
  let issued: { digest: Buffer; until: number; remaining: number } | undefined;
  let paired: Buffer | undefined;

  function millisecondsLeft() {
    return Math.max(0, Math.min(absolute, idle) - now());
  }

  function revoke() {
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
      if (!millisecondsLeft() || !issued || !codePattern.test(code)) return;
      if (now() >= issued.until) {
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
      idle = now() + idleLifetime;
      idleGeneration++;
      return { bearer, expiresInMs: Math.ceil(millisecondsLeft()) };
    },
    authorizedTiming(
      authorization: string | undefined,
    ): SessionTiming | undefined {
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
      return {
        schemaVersion: 1,
        idleGeneration,
        idleRemainingMs: idle - at,
        absoluteRemainingMs: absolute - at,
      };
    },
    revoke() {
      revoke();
      absolute = idle = 0;
    },
  };
}

export type PairingState = ReturnType<typeof pairingState>;

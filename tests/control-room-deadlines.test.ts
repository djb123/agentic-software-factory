import { describe, expect, it } from "vitest";
import { describe as status, estimate } from "../src/control-room/deadlines.js";
import { pairingState } from "../src/control-room/pairing.js";

const timing = {
  schemaVersion: 2,
  cooldownRemainingMs: 0,
  idleGeneration: 2,
  idleRemainingMs: 150_000,
  absoluteRemainingMs: 180_000,
} as const;

describe("protected session clocks", () => {
  it("samples once per admission and never resets on reads", () => {
    let now = 0;
    const owner = pairingState(() => now++);
    owner.ready();
    const session = owner.redeem(owner.reissue()!);
    const auth = "Bearer " + session!.bearer;
    const at = now;
    const first = owner.authorizedTiming(auth)!;
    expect(now).toBe(at + 1);
    expect(owner.authorizedTiming(auth)).toEqual({
      ...first,
      cooldownRemainingMs: first.cooldownRemainingMs - 1,
      idleRemainingMs: first.idleRemainingMs - 1,
      absoluteRemainingMs: first.absoluteRemainingMs - 1,
    });
  });

  it("charges transit from request start, never extends on read and rejects regressions", () => {
    const first = estimate(timing, 100, 150_050);
    expect(first).toEqual({ idle: 150_050, cap: 180_050, generation: 2 });
    expect(estimate(timing, 500, first.idle, first)).toEqual(first);
    const reset = estimate(
      { ...timing, idleGeneration: 3 },
      500,
      first.idle,
      first,
    );
    expect(reset.idle).toBe(150_500);
    expect(reset.cap).toBe(first.cap);
    expect(() => estimate(timing, 600, reset.idle, reset)).toThrow();
    expect(() =>
      estimate({ ...timing, idleRemainingMs: NaN }, 0, 100),
    ).toThrow();
  });

  it("warns once per crossing and generation, suppressing a later launch limit", () => {
    const spoken = new Map<string, number>();
    const d = estimate(timing, 0, 150_000);
    expect(status(d, 29_999, spoken).announcement).toBe("");
    expect(status(d, 30_000, spoken).announcement).toMatch(
      /^Idle ends in 2 minutes/u,
    );
    expect(status(d, 119_999, spoken).announcement).toBe("");
    expect(status(d, 120_000, spoken).announcement).toMatch(
      /^Idle ends in 30 seconds/u,
    );
    expect(status(d, 120_001, spoken).announcement).toBe("");
    expect(
      status({ ...d, generation: 3 }, 120_002, spoken).announcement,
    ).toContain("30 seconds");
    expect(status(d, 150_000, new Map()).announcement).toBe("");
  });

  it("combines ties on late return with launch recovery first and no earlier urgency", () => {
    const d = estimate(
      {
        ...timing,
        absoluteRemainingMs: 150_000,
        sample: { sessionId: "s", remainingMs: 150_000 },
      },
      200,
      150_000,
    );
    const spoken = new Map<string, number>();
    const late = status(d, 121_000, spoken);
    expect(late.lead).toBe("Launch limit and Idle and Sample end together");
    expect(late.announcement).toMatch(/^Launch limit.*Restart.*Sample ends/u);
    expect(late.announcement).not.toContain("2 minutes");
    expect(status(d, 122_000, spoken).announcement).toBe("");
  });

  it("orders before rounding, excludes unreachable warnings and isolates sample IDs", () => {
    const d = {
      idle: 30_002,
      cap: 30_001,
      generation: 1,
      sample: { id: "a", end: 30_000 },
    };
    const spoken = new Map<string, number>();
    const info = status(d, 1, spoken);
    expect(info.lead).toBe("Sample ends first");
    expect(info.announcement).toMatch(/^Sample.*Launch limit/u);
    expect(info.announcement).not.toContain("Idle ends");
    d.sample.id = "b";
    expect(status(d, 2, spoken).announcement).toMatch(/^Sample/u);
  });
});

describe("local activity owner", () => {
  it("serializes resets, stale arrivals, equality and the fixed cap", () => {
    let now = 0;
    const owner = pairingState(() => now);
    owner.ready();
    const auth = "Bearer " + owner.redeem(owner.reissue()!)!.bearer;
    expect(owner.authorizedTiming(auth)?.cooldownRemainingMs).toBe(60000);
    now += 59999;
    expect(owner.renew(auth, 1).status).toBe(429);
    now += 1;
    for (let generation = 1; generation <= 50; generation++) {
      const result = owner.renew(auth, generation);
      expect(result).toMatchObject({
        status: 200,
        timing: {
          idleGeneration: generation + 1,
          idleRemainingMs: 600000,
          cooldownRemainingMs: 60000,
        },
      });
      expect(owner.renew(auth, generation).status).toBe(409);
      now += 60000;
    }
    const capped = owner.authorizedTiming(auth);
    expect(owner.renew(auth, 51)).toEqual({ status: 200, timing: capped });
    now = 3600000;
    expect(owner.renew(auth, 51).status).toBe(401);
  });
  it("orders synthetic accepted commands against pending activity without a second reset", () => {
    let now = 0.001;
    const owner = pairingState(() => now);
    owner.ready();
    const auth = "Bearer " + owner.redeem(owner.reissue()!)!.bearer;
    expect(owner.authorizedTiming(auth)?.cooldownRemainingMs).toBe(60_000);
    now = 61_000;
    expect(owner.beginActivity(auth).status).toBe(200);
    expect(owner.recordAcceptedCommand(auth)?.idleGeneration).toBe(2);
    expect(owner.renew(auth, 1).status).toBe(409);
    now += 60_000;
    expect(owner.renew(auth, 2).status).toBe(200);
    expect(owner.recordAcceptedCommand(auth)?.idleGeneration).toBe(4);
    owner.revoke();
    expect(owner.recordAcceptedCommand(auth)).toBeUndefined();
    expect(owner.renew(auth, 4).status).toBe(401);
  });

  it("exposes the next warning without moving the sample after renewal", () => {
    const old = estimate(
      {
        ...timing,
        idleRemainingMs: 40_000,
        sample: { sessionId: "fixture", remainingMs: 90_000 },
      },
      0,
      40_000,
    );
    const spoken = new Map<string, number>();
    expect(status(old, 0, spoken).announcement).not.toContain("Sample");
    const next = estimate(
      {
        ...timing,
        idleGeneration: 3,
        idleRemainingMs: 600_000,
        sample: { sessionId: "fixture", remainingMs: 90_000 },
      },
      1,
      40_000,
      old,
    );
    expect(next.sample).toEqual(old.sample);
    expect(status(next, 1, spoken).announcement).toMatch(/^Sample ends/u);
  });

  it("bounds rolling attempts, clears on reissue and rechecks after body completion", () => {
    let now = 0;
    const owner = pairingState(() => now);
    owner.ready();
    const pair = () => "Bearer " + owner.redeem(owner.reissue()!)!.bearer;
    const auth = pair();
    for (let i = 0; i < 6; i++)
      expect(owner.beginActivity(auth).status).toBe(200);
    now = 59999;
    expect(owner.beginActivity(auth)).toEqual({ status: 429, retryMs: 1 });
    now++;
    expect(owner.beginActivity(auth).status).toBe(200);
    const fresh = pair();
    expect(owner.renew(auth, 1).status).toBe(401);
    for (let i = 0; i < 6; i++)
      expect(owner.beginActivity(fresh).status).toBe(200);
    now += 600000;
    expect(owner.renew(fresh, 2).status).toBe(401);
    owner.revoke();
    expect(owner.beginActivity(fresh).status).toBe(401);
  });
});

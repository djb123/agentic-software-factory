import { describe, expect, it } from "vitest";
import { describe as status, estimate } from "../src/control-room/deadlines.js";
import { pairingState } from "../src/control-room/pairing.js";

const timing = {
  schemaVersion: 1,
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

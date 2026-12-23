import type { SessionTiming } from "./protocol.js";

export interface Deadlines {
  idle: number;
  generation: number;
  cap: number;
  sample?: { id: string; end: number };
}

function duration(value: number, limit: number) {
  return Number.isFinite(value) && value > 0 && value <= limit;
}

// A response can shorten an estimate but cannot buy time for the same clock.
export function estimate(
  t: SessionTiming,
  start: number,
  pairEnd: number,
  old?: Deadlines,
): Deadlines {
  const sample = t?.sample;
  if (
    t?.schemaVersion !== 2 ||
    !Number.isFinite(t.cooldownRemainingMs) ||
    t.cooldownRemainingMs < 0 ||
    t.cooldownRemainingMs > 60_000 ||
    !Number.isSafeInteger(t.idleGeneration) ||
    t.idleGeneration < (old?.generation ?? 1) ||
    !duration(t.idleRemainingMs, 600_000) ||
    !duration(t.absoluteRemainingMs, 3_600_000) ||
    (sample !== undefined &&
      (!sample ||
        typeof sample.sessionId !== "string" ||
        !sample.sessionId ||
        !duration(sample.remainingMs, 300_000)))
  ) {
    throw new Error("Invalid or obsolete session timing");
  }

  // Align both initial estimates to the earlier pair bound without changing
  // their relative order. Later generations can reset only idle.
  const base = old
    ? start
    : Math.min(
        start,
        pairEnd - Math.min(t.idleRemainingMs, t.absoluteRemainingMs),
      );
  const result: Deadlines = {
    generation: t.idleGeneration,
    idle: Math.min(
      base + t.idleRemainingMs,
      old?.generation === t.idleGeneration ? old.idle : Infinity,
    ),
    cap: Math.min(base + t.absoluteRemainingMs, old?.cap ?? Infinity),
  };
  if (sample)
    result.sample = {
      id: sample.sessionId,
      end: Math.min(
        base + sample.remainingMs,
        old?.sample?.id === sample.sessionId ? old.sample.end : Infinity,
      ),
    };
  return result;
}

function remaining(ms: number) {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 1) return "under 1 s";
  if (seconds < 60) return seconds + " s";
  return Math.floor(seconds / 60) + " min " + (seconds % 60) + " s";
}

export function describe(
  d: Deadlines,
  now: number,
  spoken: Map<string, number>,
) {
  const access = Math.min(d.idle, d.cap);
  const clocks = [
    { name: "Launch limit", key: "cap", end: d.cap },
    { name: "Idle", key: "idle:" + d.generation, end: d.idle },
  ];
  if (d.sample)
    clocks.push({
      name: "Sample",
      key: "sample:" + d.sample.id,
      end: d.sample.end,
    });
  clocks.sort((a, b) => a.end - b.end);
  const first = clocks.filter((c) => c.end === clocks[0]?.end);
  const lead =
    first.map((c) => c.name).join(" and ") +
    (first.length > 1 ? " end together" : " ends first");
  const times = clocks
    .map((c) => c.name + ": " + remaining(c.end - now))
    .join(" · ");
  const recovery =
    d.cap <= d.idle
      ? "The original 60-minute limit cannot be extended, even by resetting the 10-minute idle timer. After shutdown, run factory ui and open the new address."
      : "Active use resets the 10-minute idle timer. Reading quietly? Choose Stay connected before idle ends. The 60-minute limit cannot change.";
  const warnings: string[] = [];
  const announcements: string[] = [];
  for (const key of spoken.keys())
    if (!clocks.some((c) => c.key === key)) spoken.delete(key);
  for (const c of clocks) {
    const left = c.end - now;
    if (c.end > access || left > 120_000 || left <= 0) continue;
    const threshold = left <= 30_000 ? 30 : 120;
    const tied = d.cap === d.idle && c.name !== "Sample";
    if (tied && c.name === "Idle") {
      spoken.set(c.key, threshold);
      continue;
    }
    const warning =
      (tied ? "Launch limit and idle end together in " : c.name + " ends in ") +
      (threshold === 30 ? "30 seconds" : "2 minutes") +
      " or less. " +
      (c.name === "Sample"
        ? "Unsent sample edits will be lost. Finish if ready."
        : "Launcher closes. Unsent work and launch state will be lost. " +
          (d.cap <= d.idle
            ? "Restart from the terminal afterward."
            : "Choose Stay connected to reset idle."));
    warnings.push(warning);
    if (threshold < (spoken.get(c.key) ?? Infinity)) {
      announcements.push(warning);
      spoken.set(c.key, threshold);
    }
  }
  return {
    lead,
    times,
    canReset: d.idle < d.cap,
    recovery,
    warning: warnings.join(" "),
    announcement: announcements.join(" "),
  };
}

import type { TokenUsage, UsageSummary } from "./contracts.js";

/** Reporting only. Each attempted agent execution contributes exactly one sample. */
export function summarizeUsage(samples: readonly TokenUsage[]): UsageSummary {
  const known = { input: 0, cachedInput: 0, output: 0 };
  const unavailable = { input: 0, cachedInput: 0, output: 0 };
  for (const sample of samples) {
    for (const key of ["input", "cachedInput", "output"] as const) {
      const value = sample[key];
      if (value === null) unavailable[key]++;
      else {
        if (!Number.isSafeInteger(value) || value < 0)
          throw new Error("Invalid synthetic token count.");
        known[key] += value;
        if (!Number.isSafeInteger(known[key]))
          throw new Error("Synthetic token total exceeds safe integer range.");
      }
    }
    if (
      sample.input !== null &&
      sample.cachedInput !== null &&
      sample.cachedInput > sample.input
    )
      throw new Error("Cached input exceeds input tokens.");
  }
  return {
    attempts: samples.length,
    known,
    unavailable,
    total: {
      input: unavailable.input ? null : known.input,
      cachedInput: unavailable.cachedInput ? null : known.cachedInput,
      output: unavailable.output ? null : known.output,
    },
  };
}

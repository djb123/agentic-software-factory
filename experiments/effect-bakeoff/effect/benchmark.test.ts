import { performance } from "node:perf_hooks";
import { test } from "vitest";
import { exercise } from "../tests/harness.js";
import { scenarios } from "../tests/scenarios.js";
import { runWorkflow } from "./workflow.js";

// Opt-in evidence collection only. Ordinary validation never runs timing trials.
const workload = process.env.EFFECT_BENCHMARK_WORKLOAD;
test.skipIf(workload === undefined)(
  "proposed synthetic workflow timing block",
  async () => {
    const names: Record<string, string> = {
      success: "successful end-to-end workflow",
      retry: "transient failure then retry",
      revision: "failed gate then successful revision",
    };
    const scenario = scenarios.find((entry) => entry.name === names[workload!]);
    if (!scenario)
      throw new Error(
        "Choose success, retry or revision as the benchmark workload.",
      );
    async function sample(): Promise<number> {
      let elapsed = 0;
      await exercise(async (input, context) => {
        const before = performance.now();
        const result = await runWorkflow(input, context);
        elapsed = performance.now() - before;
        return result;
      }, scenario!);
      return elapsed;
    }
    for (let i = 0; i < 10; i++) await sample();
    const milliseconds: number[] = [];
    for (let i = 0; i < 100; i++) milliseconds.push(await sample());
    const sorted = milliseconds.toSorted((a, b) => a - b);
    const mean =
      milliseconds.reduce((sum, value) => sum + value, 0) / milliseconds.length;
    console.log(
      JSON.stringify({
        workload,
        node: process.version,
        milliseconds,
        median: (sorted[49]! + sorted[50]!) / 2,
        p95: sorted[94],
        min: sorted[0],
        max: sorted[99],
        mean,
        sampleStandardDeviation: Math.sqrt(
          milliseconds.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
            99,
        ),
      }),
    );
  },
  60_000,
);

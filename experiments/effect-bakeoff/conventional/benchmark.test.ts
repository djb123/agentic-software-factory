import { test } from "vitest";
import type { RunWorkflow } from "../shared/contracts.js";
import { exercise } from "../tests/harness.js";
import { scenarios } from "../tests/scenarios.js";
import { runWorkflow } from "./workflow.js";

// Proposed instrumentation only. Independent review of boundaries and execution
// authorization are required before setting this variable. No timing in checks.
const workload = process.env.CANDIDATE_A_BENCHMARK;
test.skipIf(workload === undefined)(
  "proposed synthetic-driver benchmark",
  async () => {
    const names: Record<string, string> = {
      success: "successful end-to-end workflow",
      retry: "transient failure then retry",
      revision: "failed gate then successful revision",
    };
    const scenario = scenarios.find((item) => item.name === names[workload!]);
    if (!scenario)
      throw new Error("Select success, retry or revision workload.");
    const sample = async (): Promise<number> => {
      let elapsed: number | undefined;
      const measured: RunWorkflow = async (input, context) => {
        // Rig construction is before this wrapper; the shared driver runs while
        // this Promise is pending. Cleanup is included; oracle assertions are after.
        const before = performance.now();
        const result = await runWorkflow(input, context);
        elapsed = performance.now() - before;
        return result;
      };
      await exercise(measured, scenario);
      if (elapsed === undefined) throw new Error("No workflow measurement.");
      return elapsed;
    };
    for (let index = 0; index < 10; index++) await sample();
    const samplesMs: number[] = [];
    for (let index = 0; index < 100; index++) samplesMs.push(await sample());
    const sorted = [...samplesMs].sort((a, b) => a - b);
    const mean =
      samplesMs.reduce((sum, value) => sum + value, 0) / samplesMs.length;
    console.log(
      JSON.stringify({
        workload,
        block: process.env.CANDIDATE_A_BENCHMARK_BLOCK ?? "unspecified",
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        samplesMs,
        median: (sorted[49]! + sorted[50]!) / 2,
        p95: sorted[94],
        min: sorted[0],
        max: sorted.at(-1),
        mean,
        sampleStandardDeviation: Math.sqrt(
          samplesMs.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
            (samplesMs.length - 1),
        ),
      }),
    );
  },
  60_000,
);

import { test } from "vitest";
import { exercise } from "../tests/harness.js";
import { scenarios } from "../tests/scenarios.js";
import { runWorkflow } from "./workflow.js";

// The original diagnostic assertions are preserved at the initial checkpoint
// tag. These regressions now require the corrected driver to satisfy the oracle.
test.each([
  "failed gate then successful revision",
  "revision limit escalates",
  "ordinary blocking findings trigger revision",
  "cancellation during gate execution",
  "cancellation during gate backoff prevents retry",
])("corrected driver: %s", async (name) => {
  await exercise(
    runWorkflow,
    scenarios.find((item) => item.name === name)!,
  );
});

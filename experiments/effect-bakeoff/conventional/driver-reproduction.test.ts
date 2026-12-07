import { expect, test } from "vitest";
import type {
  ExecutionEvent,
  RunWorkflow,
  WorkflowResult,
} from "../shared/contracts.js";
import { exercise } from "../tests/harness.js";
import { scenarios } from "../tests/scenarios.js";
import { runWorkflow } from "./workflow.js";

// Diagnostic probes, not candidate acceptance tests. Each observes an assertion
// failure from the unchanged common driver and independently checks its symptom.
// No shared service, clock, cancellation, barrier or assertion is replaced.
test.each([
  {
    name: "failed gate then successful revision",
    status: "timeout",
    at: 100,
    gates: 1,
  },
  {
    name: "cancellation during gate execution",
    status: "ready",
    at: 49,
    gates: 1,
  },
  {
    name: "cancellation during gate backoff prevents retry",
    status: "ready",
    at: 10,
    gates: 2,
  },
])(
  "reproduce shared driver gap: $name",
  async ({ name, status, at, gates }) => {
    const scenario = scenarios.find((item) => item.name === name)!;
    const events: ExecutionEvent[] = [];
    let observedResult: WorkflowResult | undefined;
    let humanAborted = false;
    const observed: RunWorkflow = async (input, context) => {
      const emit = context.dependencies.emit;
      context.dependencies.emit = (event) => {
        events.push(event);
        emit(event);
      };
      const result = await runWorkflow(input, context);
      observedResult = result;
      humanAborted = context.signal.aborted;
      return result;
    };
    await expect(exercise(observed, scenario)).rejects.toThrow();
    expect(observedResult?.outcome.status).toBe(status);
    expect(events.at(-1)?.at).toBe(at);
    expect(
      events.filter(
        (event) =>
          event.type === "attempt.started" && event.stage === "quality-gate",
      ),
    ).toHaveLength(gates);
    expect(humanAborted).toBe(false);
    if (status === "timeout") {
      expect(
        events.filter(
          (event) =>
            event.type === "attempt.started" &&
            event.revision === 1 &&
            (event.stage === "code-review" || event.stage === "qa"),
        ),
      ).toMatchObject([{ at: 0 }, { at: 0 }]);
      expect(observedResult?.outcome).toMatchObject({ stage: "code-review" });
    }
    console.log(
      JSON.stringify({
        name,
        actualStatus: status,
        terminalAt: at,
        gateAttempts: gates,
        humanAborted,
      }),
    );
  },
);

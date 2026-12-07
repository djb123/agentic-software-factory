import type { AgentRole, Stage, TerminalOutcome } from "../shared/contracts.js";
import {
  syntheticFailure,
  syntheticResponse,
  unavailableUsage,
} from "../shared/fixtures.js";
import type { AgentStep, FixturePlan } from "../shared/fixtures.js";

export interface Scenario {
  id: number;
  name: string;
  plan: FixturePlan;
  status: TerminalOutcome["status"];
  counts: readonly [number, number, number, number];
  revisions: number;
  failureCode?: string;
  failureRetryable?: boolean;
  timeoutStage?: string;
  preCancelled?: boolean;
  cancelAt?: AgentRole;
  acquired?: boolean | "if_transferred";
  releaseSucceeded?: boolean;
  siblingCancelled?: boolean;
  primaryStatus?: string;
  minimumDuration?: number;
  cancelOnRetry?: boolean;
  cancelAtMs?: number;
  cancelAfterStop?: boolean;
  input?: unknown;
  cancellationExpected?: boolean;
  acquisitionAttempts?: number;
  gateAttempts?: readonly number[];
  cancelService?: Stage;
  cancelRetryStage?: Stage;
}
const fail = (role: AgentRole, transient = false): AgentStep => ({
  kind: "failure",
  failure: syntheticFailure(role, transient ? "transient" : "permanent"),
});
const gate = (passed: boolean) => ({
  kind: "value" as const,
  value: { checks: [{ name: "synthetic-check", passed }] },
});
const delayed = (role: AgentRole): AgentStep => ({
  kind: "value",
  value: syntheticResponse(role),
  delayMs: 101,
});
const normal = { counts: [1, 1, 1, 1] as const, revisions: 0 };
const stopped = { counts: [1, 0, 0, 0] as const, revisions: 0 };
const failurePlan = { agents: { specification: [fail("specification")] } };
const timeoutPlan = { agents: { specification: [delayed("specification")] } };
const cancelPlan = { agents: { specification: [delayed("specification")] } };

/** Data only; no candidate is registered or reported as passing by this file. */
export const scenarios: readonly Scenario[] = [
  {
    id: 1,
    name: "successful end-to-end workflow",
    plan: {},
    status: "ready",
    ...normal,
  },
  {
    id: 2,
    name: "transient failure then retry",
    plan: { agents: { specification: [fail("specification", true)] } },
    status: "ready",
    counts: [2, 1, 1, 1],
    revisions: 0,
    minimumDuration: 10,
  },
  {
    id: 3,
    name: "retry exhaustion",
    plan: {
      agents: {
        specification: Array.from({ length: 3 }, () =>
          fail("specification", true),
        ),
      },
    },
    status: "failed",
    counts: [3, 0, 0, 0],
    revisions: 0,
    failureCode: "transient",
    minimumDuration: 30,
  },
  {
    id: 4,
    name: "permanent failure without retry",
    plan: failurePlan,
    status: "failed",
    failureCode: "permanent",
    ...stopped,
  },
  {
    id: 5,
    name: "invalid structured response",
    plan: {
      agents: {
        specification: [
          {
            kind: "value",
            value: { role: "specification", summary: "Missing criteria" },
          },
        ],
      },
    },
    status: "failed",
    failureCode: "invalid_response",
    ...stopped,
  },
  {
    id: 6,
    name: "agent execution timeout",
    plan: timeoutPlan,
    status: "timeout",
    timeoutStage: "specification",
    minimumDuration: 100,
    ...stopped,
  },
  {
    id: 7,
    name: "cancellation before execution",
    plan: {},
    status: "cancelled",
    preCancelled: true,
    acquired: false,
    counts: [0, 0, 0, 0],
    revisions: 0,
  },
  {
    id: 8,
    name: "cancellation during execution",
    plan: cancelPlan,
    status: "cancelled",
    cancelAt: "specification",
    ...stopped,
  },
  {
    id: 9,
    name: "review execution failure cancels sibling",
    plan: {
      agents: {
        "code-review": [fail("code-review")],
        qa: [{ ...delayed("qa"), delayMs: 10_000 }],
      },
    },
    status: "failed",
    failureCode: "permanent",
    siblingCancelled: true,
    ...normal,
  },
  {
    id: 10,
    name: "cleanup after success",
    plan: {},
    status: "ready",
    ...normal,
  },
  {
    id: 11,
    name: "cleanup after failure",
    plan: failurePlan,
    status: "failed",
    failureCode: "permanent",
    ...stopped,
  },
  {
    id: 11,
    name: "cleanup after timeout",
    plan: timeoutPlan,
    status: "timeout",
    ...stopped,
  },
  {
    id: 11,
    name: "cleanup after cancellation",
    plan: cancelPlan,
    status: "cancelled",
    cancelAt: "specification",
    ...stopped,
  },
  {
    id: 12,
    name: "failed gate then successful revision",
    plan: { gates: [gate(false), gate(true)] },
    status: "ready",
    counts: [1, 2, 2, 2],
    revisions: 1,
  },
  {
    id: 13,
    name: "revision limit escalates",
    plan: { gates: [gate(false), gate(false), gate(false)] },
    status: "escalated",
    counts: [1, 3, 3, 3],
    revisions: 2,
  },
  {
    id: 14,
    name: "known event and token metrics",
    plan: {},
    status: "ready",
    ...normal,
  },
  {
    id: 14,
    name: "unavailable token metrics remain unavailable",
    plan: {
      agents: {
        builder: [
          {
            kind: "value",
            value: syntheticResponse("builder"),
            usage: unavailableUsage,
          },
        ],
      },
    },
    status: "ready",
    ...normal,
  },
  {
    id: 15,
    name: "cleanup failure after success",
    plan: {
      release: [
        {
          kind: "failure",
          failure: syntheticFailure("cleanup", "cleanup_failed"),
        },
      ],
    },
    status: "cleanup_failed",
    primaryStatus: "ready",
    releaseSucceeded: false,
    ...normal,
  },
  {
    id: 15,
    name: "cleanup failure retains primary failure",
    plan: {
      ...failurePlan,
      release: [
        {
          kind: "failure",
          failure: syntheticFailure("cleanup", "cleanup_failed"),
        },
      ],
    },
    status: "cleanup_failed",
    primaryStatus: "failed",
    releaseSucceeded: false,
    ...stopped,
  },
  {
    id: 16,
    name: "unexpected agent exception is actionable",
    plan: { agents: { specification: [{ kind: "throw" }] } },
    status: "failed",
    failureCode: "unexpected_exception",
    ...stopped,
  },
  {
    id: 16,
    name: "unexpected acquisition exception",
    plan: { acquire: [{ kind: "throw" }] },
    status: "failed",
    failureCode: "unexpected_exception",
    acquired: false,
    counts: [0, 0, 0, 0],
    revisions: 0,
  },
  {
    id: 16,
    name: "unexpected cleanup exception",
    plan: { release: [{ kind: "throw" }] },
    status: "cleanup_failed",
    primaryStatus: "ready",
    releaseSucceeded: false,
    ...normal,
  },
  {
    id: 4,
    name: "acquisition failure transfers no ownership",
    plan: {
      acquire: [{ kind: "failure", failure: syntheticFailure("acquire") }],
    },
    status: "failed",
    failureCode: "permanent",
    acquired: false,
    counts: [0, 0, 0, 0],
    revisions: 0,
  },
  {
    id: 12,
    name: "ordinary blocking findings trigger revision",
    plan: {
      agents: {
        "code-review": [
          {
            kind: "value",
            value: {
              role: "code-review",
              summary: "Review completed",
              findings: [
                { severity: "major", message: "Revise synthetic patch" },
              ],
            },
          },
        ],
      },
    },
    status: "ready",
    counts: [1, 2, 2, 2],
    revisions: 1,
  },
  {
    id: 1,
    name: "minor findings permit human review",
    plan: {
      agents: {
        qa: [
          {
            kind: "value",
            value: {
              role: "qa",
              summary: "QA completed",
              findings: [
                { severity: "minor", message: "Optional improvement" },
              ],
            },
          },
        ],
      },
    },
    status: "ready",
    ...normal,
  },
  {
    id: 15,
    name: "cleanup has independent bounded deadline",
    plan: { release: [{ kind: "value", value: undefined, delayMs: 51 }] },
    status: "cleanup_failed",
    primaryStatus: "ready",
    releaseSucceeded: false,
    minimumDuration: 50,
    ...normal,
  },
  {
    id: 6,
    name: "overall deadline bounds revision work",
    gateAttempts: [1, 1],
    plan: {
      agents: {
        specification: [
          { ...fail("specification", true), delayMs: 99 },
          { ...fail("specification", true), delayMs: 99 },
          {
            kind: "value",
            value: syntheticResponse("specification"),
            delayMs: 99,
          },
        ],
        builder: Array.from({ length: 3 }, () => ({
          kind: "value" as const,
          value: syntheticResponse("builder"),
          delayMs: 99,
        })),
        "code-review": Array.from({ length: 3 }, () => ({
          kind: "value" as const,
          value: syntheticResponse("code-review"),
          delayMs: 99,
        })),
        qa: Array.from({ length: 3 }, () => ({
          kind: "value" as const,
          value: syntheticResponse("qa"),
          delayMs: 99,
        })),
      },
      gates: Array.from({ length: 3 }, () => ({ ...gate(false), delayMs: 49 })),
    },
    status: "timeout",
    timeoutStage: "workflow",
    counts: [3, 3, 3, 3],
    revisions: 2,
    minimumDuration: 1_000,
  },
  {
    id: 4,
    name: "permanent failure cannot opt into retry",
    plan: {
      agents: {
        specification: [
          {
            kind: "failure",
            failure: { ...syntheticFailure("specification"), retryable: true },
          },
        ],
      },
    },
    status: "failed",
    failureCode: "permanent",
    failureRetryable: true,
    ...stopped,
  },
  {
    id: 4,
    name: "transient code alone does not authorize retry",
    plan: {
      agents: {
        specification: [
          {
            kind: "failure",
            failure: {
              ...syntheticFailure("specification", "transient"),
              retryable: false,
            },
          },
        ],
      },
    },
    status: "failed",
    failureCode: "transient",
    failureRetryable: false,
    ...stopped,
  },
  {
    id: 7,
    name: "invalid input fails before acquisition",
    input: { kind: "unapproved" },
    plan: {},
    status: "failed",
    failureCode: "invalid_input",
    acquired: false,
    counts: [0, 0, 0, 0],
    revisions: 0,
  },
  {
    id: 8,
    name: "cancellation during backoff never starts retry",
    plan: { agents: { specification: [fail("specification", true)] } },
    status: "cancelled",
    cancelOnRetry: true,
    ...stopped,
  },
  {
    id: 6,
    name: "response at exact operation deadline times out",
    cancellationExpected: false,
    plan: {
      agents: {
        specification: [{ ...delayed("specification"), delayMs: 100 }],
      },
    },
    status: "timeout",
    timeoutStage: "specification",
    minimumDuration: 100,
    ...stopped,
  },
  {
    id: 8,
    name: "same-checkpoint human cancellation precedes timeout",
    plan: timeoutPlan,
    status: "cancelled",
    cancelAtMs: 100,
    ...stopped,
  },
  {
    id: 11,
    name: "later cancellation does not overwrite latched failure or cancel cleanup",
    plan: {
      ...failurePlan,
      release: [{ kind: "value", value: undefined, delayMs: 20 }],
    },
    status: "failed",
    failureCode: "permanent",
    cancelAfterStop: true,
    ...stopped,
  },
  {
    id: 2,
    name: "review retries while sibling remains useful",
    plan: {
      agents: {
        "code-review": [fail("code-review", true)],
        qa: [{ ...delayed("qa"), delayMs: 20 }],
      },
    },
    status: "ready",
    counts: [1, 1, 2, 1],
    revisions: 0,
    minimumDuration: 20,
  },
  {
    id: 5,
    name: "invalid reviewer response cancels sibling",
    plan: {
      agents: {
        "code-review": [{ kind: "value", value: null }],
        qa: [{ ...delayed("qa"), delayMs: 10_000 }],
      },
    },
    status: "failed",
    failureCode: "invalid_response",
    siblingCancelled: true,
    ...normal,
  },
  {
    id: 4,
    name: "quality gate execution failure is terminal",
    gateAttempts: [1],
    plan: {
      gates: [{ kind: "failure", failure: syntheticFailure("quality-gate") }],
    },
    status: "failed",
    failureCode: "permanent",
    ...normal,
  },
  {
    id: 2,
    name: "acquisition transient failure then exact retry",
    plan: {
      acquire: [
        { kind: "failure", failure: syntheticFailure("acquire", "transient") },
      ],
    },
    status: "ready",
    acquisitionAttempts: 2,
    minimumDuration: 10,
    ...normal,
  },
  {
    id: 3,
    name: "acquisition retry exhaustion",
    plan: {
      acquire: Array.from({ length: 3 }, () => ({
        kind: "failure" as const,
        failure: syntheticFailure("acquire", "transient"),
      })),
    },
    status: "failed",
    failureCode: "transient",
    acquisitionAttempts: 3,
    acquired: false,
    counts: [0, 0, 0, 0],
    revisions: 0,
    minimumDuration: 30,
  },
  {
    id: 6,
    name: "acquisition timeout at fifty milliseconds",
    plan: {
      acquire: [
        { kind: "value", value: { id: "synthetic-lease" }, delayMs: 51 },
      ],
    },
    status: "timeout",
    timeoutStage: "acquire",
    cancellationExpected: false,
    acquired: false,
    counts: [0, 0, 0, 0],
    revisions: 0,
    minimumDuration: 50,
  },
  {
    id: 6,
    name: "acquisition at exact deadline cannot progress and cleans any transferred ownership",
    plan: {
      acquire: [
        { kind: "value", value: { id: "synthetic-lease" }, delayMs: 50 },
      ],
    },
    status: "timeout",
    timeoutStage: "acquire",
    cancellationExpected: false,
    acquired: "if_transferred",
    counts: [0, 0, 0, 0],
    revisions: 0,
    minimumDuration: 50,
  },
  {
    id: 1,
    name: "acquisition one millisecond before deadline succeeds",
    plan: {
      acquire: [
        { kind: "value", value: { id: "synthetic-lease" }, delayMs: 49 },
      ],
    },
    status: "ready",
    minimumDuration: 49,
    ...normal,
  },
  {
    id: 8,
    name: "cancellation during acquisition transfers no ownership",
    plan: {
      acquire: [
        { kind: "value", value: { id: "synthetic-lease" }, delayMs: 49 },
      ],
    },
    status: "cancelled",
    cancelService: "acquire",
    acquired: false,
    counts: [0, 0, 0, 0],
    revisions: 0,
  },
  {
    id: 8,
    name: "cancellation during acquisition backoff prevents retry",
    plan: {
      acquire: [
        { kind: "failure", failure: syntheticFailure("acquire", "transient") },
      ],
    },
    status: "cancelled",
    cancelOnRetry: true,
    cancelRetryStage: "acquire",
    acquired: false,
    counts: [0, 0, 0, 0],
    revisions: 0,
  },
  {
    id: 2,
    name: "gate transient failure then exact retry",
    plan: {
      gates: [
        {
          kind: "failure",
          failure: syntheticFailure("quality-gate", "transient"),
        },
      ],
    },
    status: "ready",
    gateAttempts: [2],
    minimumDuration: 10,
    ...normal,
  },
  {
    id: 3,
    name: "gate retry exhaustion",
    plan: {
      gates: Array.from({ length: 3 }, () => ({
        kind: "failure" as const,
        failure: syntheticFailure("quality-gate", "transient"),
      })),
    },
    status: "failed",
    failureCode: "transient",
    gateAttempts: [3],
    minimumDuration: 30,
    ...normal,
  },
  {
    id: 6,
    name: "gate timeout at fifty milliseconds",
    plan: { gates: [{ ...gate(true), delayMs: 51 }] },
    status: "timeout",
    timeoutStage: "quality-gate",
    cancellationExpected: false,
    gateAttempts: [1],
    minimumDuration: 50,
    ...normal,
  },
  {
    id: 6,
    name: "gate response at exact deadline times out",
    plan: { gates: [{ ...gate(true), delayMs: 50 }] },
    status: "timeout",
    timeoutStage: "quality-gate",
    cancellationExpected: false,
    gateAttempts: [1],
    minimumDuration: 50,
    ...normal,
  },
  {
    id: 1,
    name: "gate one millisecond before deadline succeeds",
    plan: { gates: [{ ...gate(true), delayMs: 49 }] },
    status: "ready",
    minimumDuration: 49,
    ...normal,
  },
  {
    id: 8,
    name: "cancellation during gate execution",
    plan: { gates: [{ ...gate(true), delayMs: 49 }] },
    status: "cancelled",
    gateAttempts: [1],
    cancelService: "quality-gate",
    ...normal,
  },
  {
    id: 8,
    name: "cancellation during gate backoff prevents retry",
    plan: {
      gates: [
        {
          kind: "failure",
          failure: syntheticFailure("quality-gate", "transient"),
        },
      ],
    },
    status: "cancelled",
    gateAttempts: [1],
    cancelOnRetry: true,
    cancelRetryStage: "quality-gate",
    ...normal,
  },
  {
    id: 16,
    name: "unexpected gate exception is actionable",
    plan: { gates: [{ kind: "throw" }] },
    status: "failed",
    failureCode: "unexpected_exception",
    gateAttempts: [1],
    ...normal,
  },
  {
    id: 12,
    name: "gate retry counters reset independently for each revision",
    plan: {
      gates: [
        {
          kind: "failure",
          failure: syntheticFailure("quality-gate", "transient"),
        },
        gate(false),
        {
          kind: "failure",
          failure: syntheticFailure("quality-gate", "transient"),
        },
        gate(true),
      ],
    },
    status: "ready",
    gateAttempts: [2, 2],
    counts: [1, 2, 2, 2],
    revisions: 1,
    minimumDuration: 20,
  },
  {
    id: 6,
    name: "builder operation deadline is enforced",
    plan: { agents: { builder: [delayed("builder")] } },
    status: "timeout",
    timeoutStage: "builder",
    counts: [1, 1, 0, 0],
    revisions: 0,
    minimumDuration: 100,
  },
  {
    id: 6,
    name: "code review timeout cancels its running sibling",
    plan: {
      agents: {
        "code-review": [delayed("code-review")],
        qa: [{ ...delayed("qa"), delayMs: 10_000 }],
      },
    },
    status: "timeout",
    timeoutStage: "code-review",
    siblingCancelled: true,
    minimumDuration: 100,
    ...normal,
  },
  {
    id: 6,
    name: "QA operation deadline is enforced after its sibling completes",
    plan: { agents: { qa: [delayed("qa")] } },
    status: "timeout",
    timeoutStage: "qa",
    minimumDuration: 100,
    ...normal,
  },
  {
    id: 3,
    name: "review task exhaustion cancels its sibling after exact bounded retries",
    plan: {
      agents: {
        "code-review": Array.from({ length: 3 }, () =>
          fail("code-review", true),
        ),
        qa: [{ ...delayed("qa"), delayMs: 10_000 }],
      },
    },
    status: "failed",
    failureCode: "transient",
    siblingCancelled: true,
    counts: [1, 1, 3, 1],
    revisions: 0,
    minimumDuration: 30,
  },
  {
    id: 2,
    name: "QA task can retry while code review remains useful",
    plan: {
      agents: {
        qa: [fail("qa", true)],
        "code-review": [{ ...delayed("code-review"), delayMs: 20 }],
      },
    },
    status: "ready",
    counts: [1, 1, 1, 2],
    revisions: 0,
    minimumDuration: 20,
  },
  {
    id: 6,
    name: "agent timeout uses the retried attempt deadline",
    plan: {
      agents: {
        specification: [
          { ...fail("specification", true), delayMs: 40 },
          delayed("specification"),
        ],
      },
    },
    status: "timeout",
    timeoutStage: "specification",
    counts: [2, 0, 0, 0],
    revisions: 0,
    minimumDuration: 150,
  },
  {
    id: 6,
    name: "acquisition timeout uses the retried attempt deadline",
    plan: {
      acquire: [
        {
          kind: "failure",
          failure: syntheticFailure("acquire", "transient"),
          delayMs: 40,
        },
        { kind: "value", value: { id: "synthetic-lease" }, delayMs: 51 },
      ],
    },
    status: "timeout",
    timeoutStage: "acquire",
    acquisitionAttempts: 2,
    acquired: false,
    cancellationExpected: false,
    counts: [0, 0, 0, 0],
    revisions: 0,
    minimumDuration: 100,
  },
  {
    id: 6,
    name: "gate timeout uses the retried attempt deadline",
    plan: {
      gates: [
        {
          kind: "failure",
          failure: syntheticFailure("quality-gate", "transient"),
          delayMs: 40,
        },
        { ...gate(true), delayMs: 51 },
      ],
    },
    status: "timeout",
    timeoutStage: "quality-gate",
    gateAttempts: [2],
    cancellationExpected: false,
    minimumDuration: 100,
    ...normal,
  },
];

# Effect bake-off: common experimental foundation

Part of [Issue #11](https://github.com/djb123/agentic-software-factory/issues/11).
Foundation prepared December 6, 2026. At preparation it was pending independent
review and explicit human approval, with neither candidate implemented.
**No comparative score or technology recommendation exists.**

December 7 status: the approved original foundation is
`5ac0b5b9d8faa75dd42220e202c882c0d62e831e`. Assignment 2F proposes a
[shared-driver coordination correction](foundation-correction.md). Both incomplete
local candidates reportedly passed 56/61 first-trial cases; they were not inspected
or rerun here. Those historical results are preserved. Independent correction
review, human approval and actual candidate reruns remain pending.

## Layout and quality checks

| Location                                                             | Responsibility                                                 |
| -------------------------------------------------------------------- | -------------------------------------------------------------- |
| [shared/contracts.ts](shared/contracts.ts)                           | Framework-independent service, event and result contracts      |
| [shared/policy.ts](shared/policy.ts)                                 | Exact frozen experimental limits                               |
| [shared/validation.ts](shared/validation.ts)                         | Independent bounded input/response validation                  |
| [shared/fixtures.ts](shared/fixtures.ts)                             | Scripted outcomes, virtual clock, barriers and instrumentation |
| [shared/trace.ts](shared/trace.ts)                                   | Independent service, signal, validation and emission records   |
| [shared/metrics.ts](shared/metrics.ts)                               | Reporting-only aggregation of synthetic usage                  |
| [tests/scenarios.ts](tests/scenarios.ts)                             | Mandatory scenarios and boundary variants                      |
| [tests/harness.ts](tests/harness.ts)                                 | Reusable behavioral oracle and deterministic driver            |
| [tests/evidence.ts](tests/evidence.ts)                               | Independent timing, overlap, operation and causal assertions   |
| [tests/oracle.test.ts](tests/oracle.test.ts)                         | Isolated negative behavioral-evidence regressions              |
| [tests/validation.test.ts](tests/validation.test.ts)                 | Strict severity and dense-array regressions                    |
| [tests/foundation.test.ts](tests/foundation.test.ts)                 | Independently executed fixture and oracle tests                |
| [tests/dependency.test.ts](tests/dependency.test.ts)                 | Stable Effect API/toolchain smoke probe                        |
| [conventional/](conventional/README.md), [effect/](effect/README.md) | Reserved candidate directories; documentation only             |

The root typecheck includes `experiments/**/*.ts`; ESLint and Prettier already
traverse these files and Vitest discovers the experimental `*.test.ts` files.
The existing build configuration includes only `src/**/*.ts` with `rootDir: src`.
Experiments stay outside production-oriented output; there is no experiment
runtime import from existing source and no change to the Codex adapter or its tests.
Keeping tests alongside this experiment avoids production imports or a new
workspace/package dependency graph.

## Common contracts and boundaries

Input is a bounded `approved-synthetic-issue`, never a real issue fetch. A
`RunWorkflow` receives unknown input, a run identity, a caller AbortSignal and
injected agent, resource, quality-gate, validation, clock and event services.
Agent requests identify role, operation, attempt (1–3) and revision (0–2), and
carry validated specification/implementation and revision feedback. Operation IDs
remain constant across retries and differ across roles and revisions.

Responses are role-discriminated: specification criteria, a synthetic builder
artifact, or review findings. Validators reject missing/extra properties, wrong
roles, empty/oversized text, excessive arrays and unrecognized finding severities.
Arrays must be dense with an own element at every index, and finding severity
must be a permitted primitive string; coercion is not validation.
Candidate code must validate every response before consuming it. Validation is a
small fixed schema, not a configurable schema engine or a security sandbox.
Injected services are trusted fixtures; their implementation may deliberately
throw or return malformed agent output. Raw exception text and abort reasons must
never be copied into public failures.

Execution results distinguish successful response, typed execution failure and
cancellation. Workflow results distinguish ready for human review, typed failure,
timeout, human cancellation, revision-limit escalation and cleanup failure retaining
the primary outcome. There is no merge, approval, delivery integration or real
artifact. Resource ownership transfers on successful acquisition and is released
once. Token fields can independently be unavailable (`null`). Events carry run,
operation, attempt and revision identity with monotonic time and causal sequence.

Shared code contains **no workflow runner**, retry loop, timeout coordinator,
revision loop, concurrent review coordinator or cleanup coordinator. Candidates
implement those mechanisms independently. Shared validators, constants, reporting
functions, scripts and assertions expose the same workload without hiding the
comparison's meaningful implementation differences.

## Read before implementation

- [Execution policy and rationale](policy.md).
- [Behavioral scenarios, oracle and fixture usage](testing.md).
- [Dependency verification and licensing](dependency-verification.md).
- [Evaluation anchors and measurements](evaluation.md).
- [Candidate isolation and assignment handoff](handoff.md).

## Reproduce foundation validation

Use existing Node.js 24 LTS and npm 11; verify both versions. Do not update global
tools or bypass strict engines. From the repository root:

```sh
npm ci
npm run check
git diff --check
npm test -- experiments/effect-bakeoff/tests
npx tsc --project tsconfig.build.json --listFilesOnly
```

The last command's project file list must contain no experimental files.
`npm run check` includes all applicable experimental type/lint/format/test checks
but emits only the existing source. All 16 candidate behavioral scenarios remain
**pending integration for both candidates**; passing foundation tests is not
evidence for those scenarios. See the PR for actual local and final-head hosted
validation, including dependency advisories and environment limitations.

## Known limits and subprocess decision

The common comparison deliberately uses in-memory synthetic resources and
cancellation-aware agents. A new OS subprocess fixture is **excluded** from this
foundation: it would confound orchestration with a second process adapter, add
platform scheduling noise and duplicate the existing separately tested POSIX
Codex spike. The experiment tests explicit cancellation propagation and ownership,
not OS containment. Neither an AbortSignal nor Effect interruption independently
terminates an OS process.

Any later approved process integration must observe root exit/close, descendant
termination independently, signal escalation and bounded cleanup, and report
cleanup failure when termination cannot be confirmed. Use an owned, bounded,
repository-local synthetic process with no shell, credentials, network or live
model execution. The spike's escaped-process, filesystem, credential, network,
quota and platform limitations remain. Do not treat process groups, worktrees,
passing tests or repository instructions as a security sandbox.

One implementation trial per candidate, fixed synthetic agents and a narrow
workflow cannot establish broad reliability, learning curves, production safety
or statistically significant superiority. No production adoption ADR is created.

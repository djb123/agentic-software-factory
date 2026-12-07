# Candidate B — Effect 4.2.1

Part of [Issue #11](https://github.com/djb123/agentic-software-factory/issues/11).
Dated implementation journal and evidence: December 7, 2026. This is an isolated
synthetic candidate for independent review, with no technology selection or
production adoption. The frozen common documents describe foundation history;
this directory records the completed candidate and its resumed trial.

## Identities, controlled rerun and scope

| Identity                                                             | SHA                                                                                     |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Original approved foundation                                         | `5ac0b5b9d8faa75dd42220e202c882c0d62e831e`                                              |
| Preserved initial checkpoint/tag `experiment-11-candidate-b-initial` | `3db3be75ed4d27edf69a4b821fcc38d077d6b36c`                                              |
| Approved corrected foundation                                        | `a02166352da036d1b0c9bf0f2d60e917b84d2dc0`                                              |
| Post-correction merge / pre-change controlled rerun                  | `41ac5e9443b8ac792fee2ef5c5aaa36313f72613`                                              |
| Final candidate head and exact-head hosted checks                    | Recorded in the delivery PR and final response, avoiding a self-referential commit hash |

The existing branch is `spike/11-candidate-b`. It was clean at initial entry and
at resumption; the approved corrected foundation was verified as an ancestor of
the post-correction HEAD. Every delta from the corrected foundation is confined
to this candidate directory. The branch and checkpoint tag were preserved; no
new branch/worktree, merge or amendment was performed by this builder.

Original blocked result: **56/61** common cases. The unchanged preserved
implementation immediately passed **61/61** on the corrected foundation, before
any implementation changes. Final local result after candidate corrections:
**61/61** plus **21 focused private tests**. See the
[complete case-by-case results](behavioral-results.md).

The maintainer authorized resumption after independently reviewed/human-approved
[correction PR #13](https://github.com/djb123/agentic-software-factory/pull/13).
This is a shared-foundation interruption and human intervention to resolve a
blocker, separately recorded from candidate corrections. The historical
[driver correction record](../foundation-correction.md) and revised handoff were
read. No other candidate worktree, branch, commit, implementation, session or
results were inspected by this builder. No comparative evaluation was performed.

Common contracts, policy, validators, fixtures, scenarios, oracle, methodology,
manifests/lockfile, root configuration, production source and existing tests are
unchanged relative to the corrected foundation. Architectural and journal evidence
is kept here to honor the candidate-only editing boundary. No real model, Codex
subprocess, external repository or GitHub mutation is used by `runWorkflow`.
The final branch push and draft PR are delivery actions, outside the synthetic
workflow. No merge, issue closure, approval, deployment or adoption ADR exists.

## Implementation decisions

`workflow.ts` exports the framework-independent `RunWorkflow` as `runWorkflow`.
Effect 4.2.1 remains the exact preinstalled experimental development dependency.
API guidance came from its installed source/declarations and the foundation's
[version-matched verification](../dependency-verification.md), pinned upstream to
`97bb35b0d030a3423dd7ddb3517adfe7a1e4592b`. No upstream implementation was copied.

- Effect composition and typed `PrimaryOutcome` errors express the complete
  acquisition, specification, builder, concurrent reviews, gates and revision flow.
  A single Context service with `Layer.succeed` supplies agent tasks with the
  injected dependencies; run-owned state and event publication remain local.
- `Effect.all` limits review concurrency to two. A review owns its transient
  retries; terminal task failure interrupts its unnecessary sibling and joins it.
  Findings remain successful review data. Gate failures become execution errors;
  negative checks and blocking findings trigger at most two revisions, then
  escalation. Feedback and operation identities are rebuilt for each cycle.
- `Schedule.recurs(2)` with 10/20 ms delays permits three attempts, and both the
  failure code and retryable flag must allow retry. Schedule evaluation precedes
  its retry predicate in v4; retry events are guarded accordingly.
- An explicit Effect Clock adapter routes every Effect sleep, timeout and retry
  delay through the common monotonic clock. Effective attempt deadlines clip to
  the original overall deadline. Expired attempts remain observable through
  terminal arbitration even if their Promise finalizers have already run.
- Every service receives a fresh operation AbortSignal. Both human cancellation
  and Effect interruption reach it; direct human propagation is synchronous.
  Callback finalizers await the actual service Promise and remove bridge
  listeners. Finish events preserve returned status and usage even when the
  primary outcome prevents consuming the result. Exact deadline responses lose
  to timeout without discarding their available usage.
- A microtask arbitration checkpoint collects already-settled competing failures
  and applies role priority before latching. It neither advances time nor waits
  for unfinished work. Human/overall/expired-attempt precedence is checked before
  latching; later conditions cannot overwrite the primary outcome.
- A scoped `acquireRelease` finalizer is registered before acquisition. Run-local
  ownership records successful transfer even during interruption, so late leases
  are released exactly once after joined work. Cleanup uses a fresh independent
  signal and its own total 50 ms grace. Release failure/throw/timeout becomes a
  domain `cleanup_failed` retaining the primary outcome. Delivery follows only
  confirmed cleanup and a ready primary outcome.

## Private tests and correction history

The retained [private tests](integration.test.ts) use the real candidate and
corrected common driver, with independently observed adapters where needed. They
cover human precedence over input/response/acquisition/overall races; cancellation
following ready; failure at the exact deadline; simultaneous review failures in
normal and reversed Promise settlement order; QA failure during sibling backoff;
a sibling deadline competing with failure; retries in all revisions; late lease
transfer; joining a cooperative interrupted Promise with returned usage; cleanup
at 49/50/51 ms; synchronous adapter/validator throws; and independent concurrent
workflow invocations. They check listeners, timers, actual settlement and absence
of post-return emissions. No obsolete diagnostic assertion remains registered.

Preserved original trial:

1. Restricted `npm ci` failed with registry `ENOTFOUND`; an auto-reviewed network
   retry installed the locked packages. A later cache-backed install restored
   consistency after the first restricted attempt finished. No global tools or
   dependency policy changed.
2. First typecheck failed on a missing Effect service-environment parameter.
   First common run: **29 passed / 32 failed**. The candidate then corrected that
   type and retry events incorrectly emitted during nonretryable schedule checks.
3. Corrected original run: **56 passed / 5 failed**, comprising three revision
   cases and gate execution/backoff cancellation. Implementation stopped under
   the shared-defect rule. Original full check: **186 passed / 5 failed**;
   separate build and whitespace checks passed.
4. The original sanitized diagnostic evidence remains in Git at
   [the checkpoint README](https://github.com/djb123/agentic-software-factory/blob/3db3be75ed4d27edf69a4b821fcc38d077d6b36c/experiments/effect-bakeoff/effect/README.md).
   Temporary logging tests were removed before the checkpoint; their original
   source was never committed and is unavailable as a Git artifact. One added
   diagnostic abort observer caused a listener-count failure of its own; that
   instrumentation was removed and is not acceptance evidence.

Resumed trial:

1. Before any code change, all **61 common cases passed** at the merge SHA above.
   `npm ci --cache .cache/npm` installed 137 locked packages successfully, retaining
   the existing optional `fsevents` script warning.
2. First private run: **19/20 passed**. A same-checkpoint human/response race
   exposed delayed service abort propagation and a finish-status mismatch. Added
   synchronous human-to-operation propagation and retained actual service status.
3. Subsequent run: **80/81 candidate tests passed**. A reviewer deadline could
   lose to a sibling failure at the same timestamp. Preserved expired-attempt
   evidence through primary latching.
4. A new reversed-settlement probe then produced **20/21 private passes**: QA won
   simultaneous execution failures despite code-review priority. Added bounded
   microtask failure arbitration. All **82/82 candidate behavioral tests** passed.
5. Full validation: **230 tests passed**, with one opt-in benchmark test skipped
   because no benchmark was authorized to execute. Typecheck, zero-warning lint,
   formatting, TypeScript build and `git diff --check` passed. No failing test or
   quality gate was skipped. `npm ls --all --json` also passed.

These are recorded local correction attempts, distinct from independent review
findings and the shared driver fix. Independent candidate review remains pending;
no finding severity or comparative score is assigned by the builder.

## Measurements, dependencies and telemetry

[measure.ts](measure.ts) is a versioned test-only counting script. After staging
or at the final commit, run:

```sh
node experiments/effect-bakeoff/effect/measure.ts
```

It uses `git ls-files` restricted to the candidate/shared/test paths and counts
nonblank physical lines of tracked UTF-8 TypeScript/JavaScript files, including
imports/comments/braces. It separately counts candidate documentation, shared
implementation and shared tests. Benchmarks and measurement tooling are test
source. Lockfiles, distributions, generated output and caches are excluded. The
recorded manifest/counts are in [source-measurements.md](source-measurements.md).
No candidate-specific configuration was added. Counts are descriptive evidence.

Added direct runtime/dev dependencies, unique additional name/version pairs,
optional-platform dependencies, peers and lockfile entries: **zero**. The exact
Effect 4.2.1 package has no runtime/optional/peer closure and uses MIT with the
foundation-documented third-party notices. Its use is attributable to this
candidate: the verified foundation records **79,001,483 unpacked bytes**.
Tarball bytes, loaded-module/RSS deltas and production bundle bytes were not
measured; no production bundle exists. The locked pre-existing tooling advisory
for `minimatch@11.0.9` remains documented by the foundation; dependency audit is
not claimed clean. No unrelated fix, script approval or security relaxation was
made.

The maintainer reports initial elapsed implementation time **7 minutes 7 seconds**.
This is attributed maintainer telemetry, not reconstructed from commit timestamps.
Resumption wall time is reported separately in the delivery PR using the observed
first resumed tool call through local delivery preparation; exact active duration
and subsequent hosted-CI waits are not inferred. Shared maintenance interruption
is excluded from active candidate implementation time. Exact implementation-agent
input/cached-input/output tokens, reliable model version/reasoning setting,
platform active-duration telemetry and monetary cost are **unavailable**. The
session identifies Codex based on GPT-6, which does not establish equivalent
settings. Approval policy is `auto_review`, sandbox workspace-write with restricted
network. This resumed conversation retains the original defect context; equivalent
settings/context for another session are not assumed.

Synthetic successful workflow usage is independently asserted as 4 attempts,
input 40, cached input 8 (part of input), output 12. These are fixture metrics,
**not implementation-agent token consumption**. Retry/revision/unavailable samples
are independently asserted by the unchanged common oracle.

## Proposed benchmarks — not executed

[benchmark.test.ts](benchmark.test.ts) supplies an opt-in, test-local timing block
using the real candidate and unchanged success/retry/revision scenarios, rig,
corrected driver and oracle. Proposed commands require equivalence review before
execution; they have **not** been run during this assignment:

```sh
EFFECT_BENCHMARK_WORKLOAD=success npm test -- experiments/effect-bakeoff/effect/benchmark.test.ts
EFFECT_BENCHMARK_WORKLOAD=retry npm test -- experiments/effect-bakeoff/effect/benchmark.test.ts
EFFECT_BENCHMARK_WORKLOAD=revision npm test -- experiments/effect-bakeoff/effect/benchmark.test.ts
```

Each command creates one fresh process block: 10 warm-ups followed by 100
sequential measured samples. A future independent measurement assignment must run
five fresh blocks per workload and preserve raw samples and block order. Timing
starts immediately before `RunWorkflow` and ends when its result settles after
cleanup, excluding rig construction/assertions and including common-driver
scheduling. It reports milliseconds, median, nearest-rank p95, range, mean and
sample standard deviation. No fabricated sample outputs or measured runtime
claims are supplied. The timing test is intentionally skipped without its opt-in
environment variable, so ordinary validation performs no performance benchmark.

Fresh-process import/RSS tooling remains unavailable, requiring an equally
preloaded harness and empty ESM baseline, 20 fresh imports per target, equal Node
flags/GC policy and approved compilation/import commands. No import/RSS trial,
comparative performance benchmark, significance claim, weighted evaluation or
technology recommendation was executed. The later independent assignment must
review measurement boundaries, machine conditions and fairness before collecting
any such data.

## Limits and review handoff

Synthetic services cooperate with cancellation. Joining a noncooperative Promise
can exceed deadlines; Effect interruption and AbortSignal do not terminate OS
processes. The tests exercise cooperative external Promise boundaries without
claiming subprocess termination, execution containment, durability, distributed
execution, model cost or long-term maintainability. Release at the exact grace
boundary is reported as cleanup failure even if the underlying release has just
settled; the outcome never certifies on-time cleanup in that race.

Configured permissions and worktrees do not prove filesystem containment. No
sibling read was attempted, as the assignment forbids it; an enforced denial test
is unavailable. No out-of-checkout exploration or additional security permission
was introduced. Trusted event consumers are nonthrowing, and injected services
honor their typed contracts apart from intentionally tested exceptions and invalid
agent output. These assumptions are not production security guarantees.

The draft PR records the immutable final candidate SHA, changed-file manifest,
local evidence and hosted Quality/CodeQL verification for that exact head.
Independent review and explicit human merge approval remain required. Stop after
that delivery; Issue #11 remains open for the separate comparative assignment.

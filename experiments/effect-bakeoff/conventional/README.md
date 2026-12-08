# Candidate A — conventional TypeScript

Part of [Issue #11](https://github.com/djb123/agentic-software-factory/issues/11),
Assignment 2A. Synthetic experiment only; ready for independent review after the
final-head checks recorded in the delivery PR. No technology selection is made.

`workflow.ts` exports the framework-independent `RunWorkflow` as `runWorkflow`.
It uses async/await, discriminated results, explicit dependency injection,
AbortControllers, bounded retry/revision loops, Promise concurrency and try/finally.
No Effect or orchestration framework is imported. Shared contracts and policies
remain unchanged; experimental code stays outside production build output.

## Decisions and ownership

The workflow latches one primary outcome. Every terminal proposal checks human
cancellation and the original overall deadline first. Each attempt has its own
signal and injected-clock deadline, clipped by the overall deadline. Retry waits
use that same clock and parent scope. Only explicitly retryable transient execution
failures retry, with separate operation identities/counters for every revision.

Both reviewers start together. A task owns its own retries; a terminal task failure
aborts unnecessary sibling execution or backoff. Reviewer completions already
observable in one Promise checkpoint are processed by a microtask queue: known
terminal execution failures precede response consumption, with role order among
simultaneous execution failures. A future settlement is a later checkpoint, even at the same virtual time;
an earlier latched outcome is retained. No native workflow timers or fixed numbers
of microtask drains are used. The common driver supplies synchronization only.

Every started service is awaited, including after abort. Lease ownership is recorded
when acquisition returns successfully, including a transfer racing cancellation.
Release starts after primary stop and joined work, exactly once, using a fresh
signal and 50 ms grace anchored to the stop time. Readiness follows confirmed
cleanup. Cleanup failure retains the primary outcome and never retries release.

Generic operation acceptance keeps unknown agent responses behind the injected
validator without a response cast. Typed fixture resources/gate values pass through
identity acceptance. Exceptions receive fixed actionable messages without raw
exception/abort text. Usage is recorded per settled attempt, including discarded
boundary results; shared aggregation preserves unavailable fields.

## Validation and evidence

Use Node 24 and npm 11:

```sh
npm ci --cache .cache/npm
npm run check
git diff --check
npm test -- experiments/effect-bakeoff/conventional
node experiments/effect-bakeoff/conventional/measure-source.mjs
```

`workflow.test.ts` registers all 61 common cases. Private tests exercise simultaneous
review failures in either completion order, sibling backoff cancellation, human
cancellation at a deadline, validator exceptions, late ownership, cleanup boundaries,
fresh signals, retry/deadline coordination and the five corrected-driver cases.
The obsolete expected-failure probes live in the initial Git checkpoint history;
the current driver regressions require successful common assertions.

See [EVIDENCE.md](EVIDENCE.md) for immutable identities, actual check history,
source/dependency accounting, intervention/telemetry limits and all case results.
[BLOCKER.md](BLOCKER.md) is the historical initial report, superseded by the
approved shared correction linked from the common handoff.

## Proposed benchmark commands — do not execute without review

These instruments are supplied for later independent boundary review. The resumed
assignment prohibits comparative performance execution. No samples, ratios or
performance claims have been collected. The benchmark test is disabled during
normal checks. Output schemas below describe fields, not measured sample values.

For each workload (`success`, `retry`, `revision`), an authorized later reviewer
runs five separate fresh Vitest processes, assigning block IDs 1–5:

```sh
CANDIDATE_A_BENCHMARK=success CANDIDATE_A_BENCHMARK_BLOCK=1 node_modules/.bin/vitest run experiments/effect-bakeoff/conventional/benchmark.test.ts --silent=false --reporter=verbose
```

The benchmark wraps the actual `runWorkflow` call inside unchanged `exercise`.
Timing starts immediately before invocation and stops when its result settles
after cleanup. Rig construction and assertion processing are excluded; shared
driver scheduling and clock advances while pending are included. Every warmup and
measured result still passes the same oracle outside the timed boundary. Each
process performs ten unreported warmups then 100 sequential samples. Each output
record contains workload, block, Node/platform/architecture, all `samplesMs`,
median, nearest-rank p95, min/max, mean and sample standard deviation. Preserve all
500 samples and block medians/variation per workload; never pool distributions or
discard outliers selectively. This is workflow wall time under the synthetic
driver, not CPU time, virtual duration or production latency.

Proposed import/RSS instrumentation first emits the unchanged TypeScript project
into ignored `.cache`, then runs each measurement in a fresh process:

```sh
node_modules/.bin/tsc --project tsconfig.json --noEmit false --outDir .cache/candidate-a-measure --rootDir .
node experiments/effect-bakeoff/conventional/import-probe.mjs empty
node experiments/effect-bakeoff/conventional/import-probe.mjs candidate
```

The probe preloads identical fixture/instrumentation modules, then measures awaited
module import with `performance.now()` and RSS immediately before/after. Empty
imports use `empty.mjs`; candidate imports load the emitted `workflow.js` and its
actual module dependencies. Records contain target, Node/platform/architecture,
Node flags, GC policy, import milliseconds, absolute RSS and RSS delta. Use twenty
fresh processes per target and preserve raw outputs; no forced GC. The compilation
step is outside all timing boundaries and does not execute a benchmark.

Before collection, review these boundaries and output schemas against the common
methodology, establish equivalent harness preloads and empty-runner wall-time
baseline, record exact head/lockfile/OS/architecture/CPU/power/Node/npm, and arrange
quiet-machine blocks in the prescribed order in the separate comparison assignment.
This candidate session must not coordinate, import or execute another candidate.
No overhead ratio is available without an approved reliable denominator; no
production bundle measurement exists. Optional scripts have not been timed or
claimed as validated performance evidence.

## Limits

These are trusted in-memory services with cooperative cancellation, not OS process
containment. A noncooperative Promise can prevent joining and bounded publication;
it requires a separately approved external adapter. Trusted clock/event services
must honor their contracts; event consumers are synchronous and nonthrowing.
The fixed schema and safe-integer usage aggregation are shared experimental
constraints, not a general model protocol. No persistence, real agent execution,
GitHub workflow mutation, automatic merge/approval or deployment exists here.
Filesystem instructions and worktree isolation do not enforce a security sandbox.
Independent review and explicit human approval remain required before any merge.

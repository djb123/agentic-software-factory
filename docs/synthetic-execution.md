# Synthetic execution engine

[Issue #28](https://github.com/djb123/agentic-software-factory/issues/28) implements
the first in-memory execution slice of [ADR 0004](adr/0004-conventional-typescript-orchestration.md).
It runs cooperative simulations, not providers or commands.

## API and authority

`runSyntheticStory({ runId, plan, policy, authorization, worker, signal?, clock? })`
returns a final story result and a version 1 event trace. The caller supplies a
bounded ID for each run, a decoded proposal, trusted effective policy and a
separately approved exact [work-item snapshot](shared-domain-contracts.md#trust-boundary).
For a trusted Auto planning invocation, use
`{ ...baselinePolicy, ...auto.effectiveRequirements }` as the policy: the
planner's effective requirements already include the baseline. Never substitute
requirements extracted from the submitted plan or untrusted planner output.
Neither synthetic validation nor execution authorizes live work.

The runner revalidates the proposal, approval, permissions, evidence declarations,
effective limits and DAG before any worker call. It snapshots checked execution
inputs and gives each worker call a separate copy of its assignment and a signal.
Changes to the proposal, policy or grants after admission do not alter this
in-memory run; use its caller signal to cancel it. IDs correlate events only;
the caller is responsible for choosing unique run IDs. There is no cross-run
deduplication or shared concurrency quota.

The [lean example and Auto scenario](../tests/synthetic-runner.test.ts) are runnable:

```sh
npm test -- tests/synthetic-runner.test.ts
```

## Scheduling, terminal decisions and ownership

An assignment is pending, active or succeeded until the run stops. Among eligible
pending assignments the runner admits the first in submitted plan order. A slot
belongs to one attempt until its worker settles. Dependencies must succeed,
including the validator-required transitive dependencies from independent
verification to all implementation and deliverable-writing assignments.
Distinct assignment/session IDs express simulated separation, not proof of
actual independence.

Attempts are numbered from one. Only a validated `failed` outcome with exactly
one finding, severity `info` and code `synthetic-transient-failure`, can retry.
That marker is for simulated execution failure, not negative verification.
Retry immediately when the assignment is next eligible in plan order and the
same run deadline, attempt ceiling and concurrency bound still permit it. No
delay, backoff, repair, or retry on other causes.

The deadline starts after validation and snapshotting. It applies to all
attempts together. The clock supplies monotonic nonnegative safe integer
milliseconds and a nonthrowing, asynchronous one-shot alarm registration and
disposer; by default these are backed by Node's monotonic clock and timer.
The first latched stop remains the story cause. At each admission or completion
decision (also on caller abort and timer wake), the runner checks in this order:

1. Retain any already latched cause.
2. If the clock is at or past the deadline, stop for `deadline-exceeded`, even if
   the deadline alarm has not run and cancellation or a worker failure arrives
   first at that time. Success strictly before the deadline is required.
3. If the caller signal is aborted, stop for `human-cancelled`.
4. Otherwise apply the observed worker outcome. Before the deadline, the first
   terminal outcome observed wins; Promise completions are processed in delivery
   order, not retroactively reordered by simulated timestamp. A worker reporting
   cancellation without a latched stop is `unsolicited-cancellation`, not a
   human cancellation.

A pre-aborted caller on an otherwise admissible run does not start work or
register resources. During a run, the stop cause closes admission and aborts
active calls; a settled originating call is not aborted. The runner joins every
owned call even if its report arrives late. Late findings, evidence and success
do not affect readiness. The runner disposes its alarm registrations and caller
listener; the worker is responsible for its own simulated listeners and resources
and must release them before its Promise settles. Tests drive observable worker
arrivals and settlements before moving virtual time, with no elapsed-time sleeps.
The runner cannot force an arbitrary Promise, CPU loop, process or detached work
to stop. No filesystem/network/credential access, process or workspace ownership,
or containment claim is implied.

## Evidence, usage and events

Worker reports are normalized `AttemptOutcome` metadata. The runner checks shape,
run/assignment/attempt identity and declared evidence pairs on every report;
successful attempts must supply every declared pair, with at least one versioned
artifact reference per pair. A major or blocker finding prevents readiness even
if a worker reported success; a non-success status keeps its own failure
classification. Negative verification blocks without revision. The runner checks metadata only: not artifact existence,
contents, provenance, actual acceptance or real quality gates. The positive
terminal status **ready-for-human-review** is not completion, approval to merge
or release, or permission to run live.

The returned trace is in observation order. `story.started` marks admission;
`attempt.retrying` identifies the next attempt and immediately precedes its
`attempt.started`. Every started attempt has one `attempt.finished`, including
aborted siblings, with a typed reason when relevant. A single `story.finished`
always comes last; pre-admission rejections have only that event, and an invalid
run ID is represented by `null` instead of being echoed. Reasons contain bounded
codes/identities or the validation code and field path, never raw diagnostics.
Normalized codes and references must not contain secrets. Per-attempt usage comes
from valid identity-bound worker metadata, including failed, retried and cancelled
attempts when available. Unknown fields are `null`, not zero. Cached input is a
subset of input. No aggregates, costs or token enforcement are inferred.

The engine rejects rather than clamps unrepresentable effective limits: up to 64
assignments and 64 concurrent slots, at most 256 possible attempts per story
(assignments × effective attempts), and an overall duration at most 2,147,483,647
ms (the Node timer limit) with a safe absolute deadline. Requested/authorized
ceilings may exceed engine bounds if the checked **effective** limits do not.
The trace has at most 770 events. Each retained outcome may have at most 64
metadata entries total (findings, evidence pairs and artifact references); plans
with more than 32 required pairs on one assignment cannot fit even the minimal
successful outcome and are rejected before work. Domain IDs are at most 128
characters. This is a bounded final in-memory trace for future interface adapters,
not a stream, event bus or persistence contract.

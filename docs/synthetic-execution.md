# Synthetic execution engine

[Issue #28](https://github.com/djb123/agentic-software-factory/issues/28) implements
the first in-memory execution slice of [ADR 0004](adr/0004-conventional-typescript-orchestration.md).
[Issue #30](https://github.com/djb123/agentic-software-factory/issues/30) adds
opt-in mandatory synthetic gates and bounded revisions to the same runner.
Both modes run cooperative simulations, not providers or commands.
The later [supervised direction](adr/0005-provider-managed-supervised-execution.md)
does not change this runner or authorize live work.

## API and authority

`runSyntheticStory({ runId, plan, policy, authorization, worker, quality?, signal?, clock? })`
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

Omit `quality` for the original verification-only behavior and trace. To enable
mandatory gates, the trusted caller supplies `SyntheticQualityPolicy` separately
from the plan:

```ts
const quality: SyntheticQualityPolicy = {
  gates: [{ id: "structure" }, { id: "behavior" }],
  requestedMaxRevisions: 1,
  authorizedMaxRevisions: 1,
  runGate: ({ runId, gateId, revision }) => ({
    schemaVersion: 1,
    runId,
    gateId,
    revision,
    status: "passed",
    evidence: [{ id: "simulated-report", version: String(revision) }],
  }),
};
```

The unconditional pass above illustrates the report shape only. Fixture adapters
derive outcomes from their simulated inputs, honor their signal and settle after
releasing owned work. All listed gates are mandatory and run serially in list
order after all assignments succeed. Unique gate IDs, a nonempty list, a callable
adapter and explicit nonnegative limits are required; zero revisions is valid.
A request above the separately supplied authorization ceiling is rejected rather
than clamped. Plans, labels, skills and worker output cannot supply, change or
waive this policy.

The [runner examples](../tests/synthetic-runner.test.ts) and
[gate, revision and Auto scenarios](../tests/synthetic-revisions.test.ts) are runnable:

```sh
npm test -- tests/synthetic-runner.test.ts tests/synthetic-revisions.test.ts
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
delay, backoff or retry on other causes. A substantive correction is a new
cycle, not a retry, and consumes attempts from the same assignment counters.

The deadline starts after validation and snapshotting. It applies to all
attempts, gates and revisions together. The clock supplies monotonic nonnegative safe integer
milliseconds and a nonthrowing, asynchronous one-shot alarm registration and
disposer; by default these are backed by Node's monotonic clock and timer.
The first latched stop remains the story cause. At each admission or completion
decision (also on caller abort and timer wake), the runner checks in this order:

1. Retain any already latched cause.
2. If the clock is at or past the deadline, stop for `deadline-exceeded`, even if
   the deadline alarm has not run and cancellation or a worker failure arrives
   first at that time. Success strictly before the deadline is required.
3. If the caller signal is aborted, stop for `human-cancelled`.
4. Otherwise apply the observed worker or gate outcome. Before the deadline, the first
   terminal outcome observed wins; Promise completions are processed in delivery
   order, not retroactively reordered by simulated timestamp. A worker reporting
   cancellation without a latched stop is `unsolicited-cancellation`, not a
   human cancellation.

A pre-aborted caller on an otherwise admissible run does not start work or
register resources. During a run, the stop cause closes admission and aborts
active workers and gates; a settled originating call is not aborted. The runner joins every
owned call even if its report arrives late. Late findings, evidence and success
do not affect readiness. The runner disposes its alarm registrations and caller
listener; the worker is responsible for its own simulated listeners and resources
and must release them before its Promise settles. Tests drive observable worker
arrivals and settlements before moving virtual time, with no elapsed-time sleeps.
The runner cannot force an arbitrary Promise, CPU loop, process or detached work
to stop. No filesystem/network/credential access, process or workspace ownership,
or containment claim is implied.

## Revision identity, classification and coverage

The engine owns a small integer revision; the initial deliverable is revision 0. In gate-enabled runs it supplies `revision` and an engine-generated
`sessionId` to every attempt, in addition to the original run/assignment/attempt
identity. Echo both in each `AttemptOutcome`. The approved assignment, including
its planned session label, stays unchanged. The execution session identifies one
assignment within a run and revision, is stable across transient retries, and is
fresh and distinct from other assignments' sessions on every new cycle.

Only these two explicit correction requests are eligible:

- An independent verifier reports `blocked`, supplies every declared evidence
  pair, and reports exactly one `major` or `minor` finding with code
  `acceptance-mismatch`, plus `correction: { criterionId }`. The criterion must
  belong to an independent verification claim in that assignment.
- A gate reports `failed` with code `quality-mismatch`, nonempty normalized
  evidence, and `correction: { criterionId }`.

In both cases the criterion must be claimed by at least one approved
implementation responsibility. Only those implementation assignments receive
the relevant normalized code, criterion ID and originating attempt or gate
identity in their `corrections` field. No free-form instructions, new grants,
roles or scope are inferred. A missing owner, unauthorized criterion, blocker
or mixed finding, infrastructure fault, exhausted retry, malformed report,
security/permission failure, timeout or cancellation cannot request a revision.
An ordinary major finding still blocks, including one with the same code but
without explicit eligible classification.

A correction closes current-cycle admission immediately. Already started
siblings settle so that a terminal finding cannot be hidden by a correctable
result; a terminal stop aborts and joins them as usual. Eligible findings may
accumulate while joining, but any observed terminal stop wins over all soft
correction requests. No gates start on an unsuccessful verification cycle.
A failed gate stops the ordered gate list for that cycle; no report from that
cycle counts as a pass on another one.

When eligible and within both budgets, the runner replays the same authorized DAG
from the beginning. Full replay avoids partial invalidation rules and guarantees
that every potential writer runs before fresh independent verification and that
all gates run again on the final revision. History stays in the trace, not in
acceptance state. The same work item, grants, limits, context and deadline apply;
the runner refuses a revision when any assignment cannot receive at least one
new attempt. It stops on `revision-limit-reached` or
`revision-attempt-budget-exhausted`, rather than skipping required coverage.

Illustrative trace (each call also has a start/finish pair):

```text
r0 build #1 → verify #1 → structure passed → behavior correction-requested
revision.started r1 → build #2 → verify #2 → structure passed → behavior passed
story.finished r1 ready-for-human-review
```

## Evidence, usage and events

Worker reports are normalized `AttemptOutcome` metadata. The runner checks shape,
run/assignment/attempt identity and declared evidence pairs on every report;
successful attempts must supply every declared pair, with at least one versioned
artifact reference per pair. A major or blocker finding prevents readiness even
if a worker reported success; a non-success status keeps its own failure
classification unless it opts into the explicit correction contract above. Gate
reports must match the exact run, declared gate and current revision. A missing,
skipped, malformed or foreign result is terminal, including a report replayed for
a different gate or revision. Reports hold bounded versioned references, not
proof that an artifact exists or that a trusted adapter told the truth. The
runner checks metadata only: not artifact existence,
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
Gate-enabled runs add `gate.started` / `gate.finished` and `revision.started`;
the latter carries normalized correction findings. Attempt and gate history is
revision-tagged, and the terminal result identifies the last admitted revision.
Gates do not report worker token usage.

The engine rejects rather than clamps unrepresentable effective limits: up to 64
assignments and 64 concurrent slots, at most 256 possible attempts per story
(assignments × effective attempts), and an overall duration at most 2,147,483,647
ms (the Node timer limit) with a safe absolute deadline. Requested/authorized
ceilings may exceed engine bounds if the checked **effective** limits do not.
The original trace has at most 770 events. Gate mode allows at most eight gates
and three requested corrections (four cycles), for at most 32 gate calls and
837 total events. Each gate result has 1–16 unique evidence references, and a
correction batch has at most one request per active assignment (64), or one from
a gate. Each retained attempt outcome may have at most 64 metadata entries total
(findings, evidence pairs, artifact references and any correction request); plans
with more than 32 required pairs on one assignment cannot fit even the minimal
successful outcome and are rejected before work. Domain IDs are at most 128
characters. This is a bounded final in-memory trace for future interface adapters,
not a stream, event bus or persistence contract.

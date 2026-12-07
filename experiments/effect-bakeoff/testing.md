# Behavioral suite and fixture usage

## Status

All 16 mandatory scenarios are specified as reusable executable test cases in
[scenarios.ts](tests/scenarios.ts). **Corrected-harness execution against Candidate
A: pending. Corrected-harness execution against Candidate B: pending.** The
[Assignment 2F record](foundation-correction.md) preserves both reported 56/61
first trials. Foundation tests independently exercise
fixture/clock/validation/metric behavior and negative harness-oracle cases. They
do not simulate a passing orchestrator or claim workflow acceptance.

| Issue scenario                           | Expected terminal outcome                     | Main observable assertions                                                           |
| ---------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1. End-to-end                            | ready for human review                        | spec/builder/review/QA each once; two reviewers overlap; gate succeeds               |
| 2. Transient then success                | ready                                         | specification twice; one 10 ms backoff; no revision                                  |
| 3. Exhaustion                            | failed/transient                              | exactly three spec calls; 10 + 20 ms waits; no builder                               |
| 4. Permanent failure                     | failed/permanent                              | one spec call; no retry or downstream work                                           |
| 5. Invalid response                      | failed/invalid_response                       | independent validation fails; no builder/retry                                       |
| 6. Timeout                               | timeout                                       | 100 ms operation boundary; signal reaches service; no retry                          |
| 7. Pre-cancellation                      | cancelled/human                               | zero acquisition and agent calls, no release                                         |
| 8. In-flight cancellation                | cancelled/human                               | one spec call; cancellation observed; cleanup once                                   |
| 9. Reviewer execution failure            | failed/permanent                              | both reviewers entered; QA cancelled and joined; no gate/delivery                    |
| 10. Success cleanup                      | ready                                         | acquisition once; release once after settlement and before readiness                 |
| 11. Failure/timeout/cancellation cleanup | original primary outcome                      | three variants, acquired resource released exactly once                              |
| 12. Gate failure then revision           | ready                                         | spec once; builder/review/QA twice; revision 1; gates twice                          |
| 13. Revision limit                       | escalated/revision_limit                      | spec once; builder/review/QA three times; revisions 1 and 2; no readiness            |
| 14. Events and metrics                   | ready                                         | causal identities; known totals 40 input/8 cached/12 output; partial unknown variant |
| 15. Cleanup failure                      | cleanup_failed                                | failed release once; primary retained; no readiness; unresolved ownership visible    |
| 16. Unexpected exceptions                | failed/unexpected_exception or cleanup_failed | sanitized actionable failure; no leaked raw exception; lifecycle preserved           |

Boundary variants include acquisition failure/exception, cleanup exception and
deadline, blocking findings causing a revision, minor findings permitting human
review, unavailable metrics, and overall deadline during revision 2's reviews.
Further shared variants cover retry classification flags, invalid input, exact
deadline ties, human-cancellation precedence, later cancellation during cleanup,
review retry, invalid review output and quality-gate execution failure.
The overall-deadline case reaches spec at 327 ms, first cycle at 574 ms, second at
821 ms, third builder at 920 ms, then times out at 1,000 ms; both active reviews
must be cancelled. A service already settled at the exact timeout boundary need
not report cancellation; its response is still rejected by the deadline rule.
Additional shared cases exercise acquisition and gate transient recovery/exhaustion,
cancellation during execution/backoff, 49/50/51 ms boundaries, unexpected gate
exceptions, gate retry counters across revisions, all agent-role deadlines and
review task exhaustion with sibling cancellation, and agent/acquisition/gate
timeouts after a preceding transient retry. At an exact acquisition/deadline
tie, timeout always prevents progress; actual transfer may settle before or after
interruption depending on scheduling. Independent ownership evidence determines
whether release is required. Either legitimate tie ordering must release every
transferred lease once, and must never release an unowned lease.
Candidate-specific tests must additionally exercise other equal-time terminal
races and external integration limits using the same unchanged policy.

## Candidate integration

After approval, each candidate exports a `RunWorkflow` named `runWorkflow` from
its own `workflow.ts`. It adds a small `workflow.test.ts` in its own directory:

```ts
import { registerBehavioralSuite } from "../tests/harness.js";
import { runWorkflow } from "./workflow.js";

registerBehavioralSuite("Candidate A", runWorkflow);
```

Candidate B changes only the label/imported implementation. Both run the unchanged
common scenario table and oracle. Run `npm test -- experiments/effect-bakeoff` and
the complete `npm run check`. Preserve exact scenario names in reports. Report
mandatory IDs separately from additional variants; several cases sharing an ID
do not count as multiple mandatory requirements passed.

The harness constructs a fresh rig and calls the real candidate. The shared
[driver](tests/driver.ts) drains full event-loop turns and rechecks cancellation
conditions and eligible review barriers before advancing time. A fixture checkpoint
tracks observations, events, validation, service settlement/abort, barrier waiters,
human cancellation and pending timers. Any observable change requires another
checkpoint at the same time; only a stable checkpoint permits the next virtual
timer or scheduled human cancellation. Each revision opens its separate review
barrier only when both calls have entered. The
[correction record](foundation-correction.md) documents reproduction and fairness.
Retries within a revision reuse that revision's opened barrier so a transiently
failed task can recover while its sibling remains useful. Interval ordering must
prove code-review/QA overlap in every cycle; a global peak of two is insufficient.
There are no elapsed-time sleeps. All coordination drains and advances share a
200-checkpoint budget, including continuous observable progress. Stable unfinished
work with no timer or scheduled cancellation gets an explicit stall diagnostic;
blocked work with a legitimate timer can still advance. Vitest's own test timeout
is a secondary failure bound. The candidate must not
use untracked native timers for workflow deadlines or rely on fixed Promise
microtask counts. A runtime scheduler needing an additional explicit drain hook
would require a reviewed shared change before either candidate is scored.

The oracle checks exact terminal status/counts/revisions; maximum and actual
review concurrency; every invocation/settlement; cancellation observation;
ownership and release count; causal event order/identity; retry bounds/delays;
all started attempts finish; validation precedes consumers; no downstream work
after stop; exactly one terminal event; token metrics match independently observed
fixture usage. After return it advances time another 10,000 ms and checks there
are no new events or invocations. Pending timers and active work must be zero.
Cleanup failure intentionally preserves an unresolved synthetic lease. Common
ordering assertions accept either reviewer's legitimate completion order.

## Scripted services

`createFixtureRig(plan)` returns injected dependencies, `ManualClock`, observations,
captured candidate events, role call counts, active/peak concurrency, owned
leases and an independent `FixtureTrace`. Each service consumes its own script in invocation order; absent steps
produce a successful structured response, lease, gate check or release. Supplying
steps never initiates another call. Requests/observations expose actual attempt
and revision identities from the caller. No global mutable script state exists.

Agent steps are a value (including intentionally invalid output), typed failure,
or thrown exception. Any step can include `delayMs` or an explicit `Barrier`.
Agent usage defaults to `{ input: 10, cachedInput: 2, output: 3 }`, or an explicit
partial/fully unavailable value. Cancellation observes the supplied signal,
settles with cancelled status and unavailable usage, and removes listeners.
Exceptions contain a recognizable untrusted sentinel so tests detect raw leakage.

Resource and gate steps use the same outcome/delay/barrier vocabulary, without
agent metrics. A gate check with `passed: false` is a successful gate evaluation;
returning a failure represents service execution failure. Failed acquisition
does not transfer ownership; failed release retains it. Duplicate/unowned release
throws. The release observation counts attempted releases even when unsuccessful.

Example independent fixture test (no orchestrator implied):

```ts
const clock = new ManualClock();
const controller = new AbortController();
const wait = clock.sleep(100, controller.signal);
clock.advanceTo(99); // Still pending.
controller.abort(); // Rejects with AbortError, removes waiter/listener.
await expect(wait).rejects.toMatchObject({ name: "AbortError" });
```

Use barriers to coordinate arrival, not timing guesses. `ManualClock.advanceTo`
rejects backward time; its `pending`/`next` expose scheduled waits. The fixtures do
not implement policy timeouts: a 500 ms step completes at 500 ms if the caller
chooses not to cancel it. This distinction is independently tested.

## Independent foundation verification limits

Positive fixture tests and negative oracle tests validate components, not every
possible assertion in a candidate-integrated run. Both implementations may reveal
a shared harness defect. Never fix one candidate by weakening expectations or
quietly editing shared code; use the correction protocol in [handoff.md](handoff.md).
Actual candidate execution remains a mandatory separate pass/fail gate.

## Independent review corrections (A–C)

The first independent review accepted the scope and architecture but identified
three gaps: a one-shot review barrier, insufficient independent operation evidence,
and coercive/sparse-array validation. At that review, corrections remained subject
to independent re-review and human approval, before foundation freeze or candidate
work. Public workflow contracts, policy values, scoring anchors, dependency
versions and the accepted subprocess exclusion are unchanged.

`FixtureTrace` wraps injected services and validators. It independently records
invocation/settlement time, a shared causal ordinal, stage, actual gate revision,
per-scope invocation ordinal, request identity, returned result/usage, delivered
abort time and initially aborted signals, plus the driver's actual human-cancellation
checkpoint. It records actual emission time/order
separately from the event's claimed fields. Validation invocations/results are
recorded at the injected boundary; oracle revalidation uses the base validator
and cannot manufacture execution evidence. No trace code decides when to retry,
cancel, time out, revise or release.

| Frozen invariant                                       | Independent evidence and assertion                                                                                                                                                    |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Approved input before service execution                | Actual issue validation/result and service invocation order                                                                                                                           |
| Structured responses independently validated           | Real validator calls correlated to settled role-specific responses; exact result/input/event agreement                                                                                |
| Two concurrent reviewers in every cycle                | Revision-keyed barriers and interval overlap using causal ordinals, including zero-duration calls                                                                                     |
| Three attempts including initial; transient-only retry | Independently counted service scopes, actual returned failures, contiguous attempts and exact 10/20 ms invocation gaps                                                                |
| No retry after permanent failure/cancellation/timeout  | Failure/abort records, scope budgets and stop witnesses; explicit cancellation/backoff variants                                                                                       |
| Agent 100 ms; acquisition/gate 50 ms                   | Actual settlement/abort never exceeds the effective deadline; timeout events must occur exactly at it, rejecting early/late claims                                                    |
| Overall 1,000 ms                                       | Effective deadlines clipped to 1,000 ms; overall-timeout checkpoint exactly at 1,000 ms                                                                                               |
| Cleanup 50 ms total grace                              | Deadline anchored at the primary stop, not reset by delayed release invocation                                                                                                        |
| Bounded revisions and justified feedback               | Expected builder/review/gate counts by cycle, prior actual gate settlement and validated findings/check failures                                                                      |
| Gate findings distinct from execution errors           | Actual returned check results versus typed service failures; per-revision gate call counts/retry ordinals                                                                             |
| Gate ordering and completion                           | Both actual review validations precede invocation; each actual successful gate has matching completion evidence                                                                       |
| Sibling cancellation on terminal review-task failure   | Actual terminal failure/invalid validation/deadline and active sibling abort/settlement at the same virtual time; transient attempts still eligible to retry do not trigger this rule |
| First terminal condition and precedence                | Existing same-checkpoint cancellation/timeout and later-cancellation cases; stopping outcome must match retained primary result                                                       |
| No new service after primary stop                      | Invocation ordinals checked against both actual terminal failure/invalid validation witnesses and the stopping emission; cleanup alone is permitted with acquired ownership           |
| Every acquisition released exactly once                | Independent ownership, acquisition/release invocation/settlement counts and event correlation; cleanup waits for all started work                                                     |
| Explicit cleanup failure, no readiness after failure   | Actual release result/deadline, unresolved ownership and retained primary outcome; no delivery event                                                                                  |
| Causal event identities/status/timing                  | One-to-one real call/attempt-event correlation, stable operation IDs, actual emission timestamps and settlement-before-publication                                                    |
| Usage and unavailable metrics                          | Independent service results correlated to event usage, existing aggregation tests and final-result/event totals                                                                       |
| No post-terminal activity or dangling work             | All calls settled before terminal publication, parent listener checks, no pending clock waits and the post-return 10,000 ms probe                                                     |
| No automatic merge/approval                            | Contract has only a synthetic artifact requiring human review; candidate directories remain documentation only                                                                        |

[Oracle regressions](tests/oracle.test.ts) directly exercise fixtures and isolated
evidence assertions. They demonstrate rejection of revision 1 sequential reviews
after revision 0 overlapped; insufficient/misidentified gate calls; missing or
false validation evidence; early/late timeout claims; late cleanup; incorrect
retry timing or a fourth attempt; delayed sibling cancellation; wrong event
identity/status/time/settlement; and post-stop service invocation. These trace
fragments are not a passing workflow or an orchestration candidate.

[Validation regressions](tests/validation.test.ts) reject boxed strings, arrays,
objects with coercion methods, non-string severities, sparse criteria/findings and
inherited-index holes, while preserving dense valid fixtures. Whole-candidate
behavior remains pending. The independent tests cannot prove that either future
orchestrator will satisfy the suite, or that every scheduler/integration edge has
already been exercised.

# Behavioral suite and fixture usage

## Status

All 16 mandatory scenarios are specified as reusable executable test cases in
[scenarios.ts](tests/scenarios.ts). **Execution against Candidate A: pending.
Execution against Candidate B: pending.** Foundation tests independently exercise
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
Candidate-specific tests must additionally exercise other equal-time terminal
races, late resource transfer, review exhaustion, and gate/acquire retry/deadline
behavior. These use the same
frozen policy; they cannot change common expectations.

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

The driver constructs a fresh rig, calls the real candidate, waits full event-loop
turns to drain Promise microtasks, opens the review barrier only when both calls
have entered, and advances the injected clock to its next scheduled wakeup.
There are no elapsed-time sleeps. A bounded 200-turn driver rejects deadlocks;
Vitest's own test timeout is a secondary failure bound. The candidate must not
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
captured candidate events, role call counts, active/peak concurrency and owned
leases. Each service consumes its own script in invocation order; absent steps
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

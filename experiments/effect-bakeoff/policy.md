# Frozen experimental execution policy

These defaults apply identically to both candidates. They are small virtual-time
values for deterministic experiments, **not production factory policy**.

| Limit                             |                               Exact value | Rationale                                                           |
| --------------------------------- | ----------------------------------------: | ------------------------------------------------------------------- |
| Concurrent reviewers              |                                         2 | Both independent disciplines start together                         |
| Attempts per retryable operation  |                       3 including initial | Makes exhaustion observable and finite                              |
| Revisions                         | 2 after initial builder/review/gate cycle | At most three implementation cycles                                 |
| Each agent attempt                |                                    100 ms | Exercises timeout without wall-clock sleeps                         |
| Each resource acquisition attempt |                                     50 ms | Bounds setup independently                                          |
| Each quality-gate attempt         |                                     50 ms | Bounds gate service execution                                       |
| Overall workflow                  |                                  1,000 ms | Includes acquisition, validation, all attempts, waits and revisions |
| Cleanup                           |                               50 ms total | Independent, finite grace period after workflow stops               |
| Retry waits                       |                          10 ms then 20 ms | Deterministic backoff without jitter or randomness                  |

## Flow and retries

Validate approved input and cancellation before acquisition or any agent call.
Acquire one synthetic workflow resource; run and validate specification once per
successful operation, then builder, then code review and QA concurrently. Both
review tasks must actually enter execution before releasing the test barrier.
After valid reviews complete, evaluate deterministic gates, even when findings
already justify a revision. A gate's negative check is ordinary domain data;
a gate service failure is an execution failure. No gates after failed execution
or invalid review output. A successful review may have findings; it must not be
misrepresented as an agent execution failure or retried for its findings.

Only a failure with **both** `code: transient` and `retryable: true` may retry
acquisition, an agent or a gate. Maintain attempt count separately for each
operation. A revision starts fresh operation identities and attempt counters.
Timeouts, human/sibling cancellation, invalid responses, permanent failures and
unexpected exceptions never retry, regardless of an inconsistent retryable flag.
Release never retries: one release invocation is the exactly-once obligation.
Retry delay begins after the preceding failed attempt settles, uses the injected
clock, is cancellable, and consumes the unchanged overall deadline. Never launch
another attempt when the workflow deadline has expired.

Each attempt receives a fresh operation AbortSignal linked to its parent scope.
Human cancellation, overall timeout, operation timeout and unnecessary sibling
work cancellation must propagate to in-flight injected services and clock waits.
Remove listeners and cancel unused deadline/backoff timers on every outcome.
Await all started services' settlement before release and terminal publication.
Synthetic services cooperate with cancellation; arbitrary noncooperative external
execution is outside this fixture's containment claim.

## Time and racing outcomes

Measure all deadlines using the injected monotonic clock, starting the overall
deadline on workflow entry, before validation/acquisition. Start each attempt
deadline immediately before its service invocation. The effective deadline is the
earlier of the attempt deadline and the original overall deadline; retries and
revisions do not reset the latter. Expired means `now >= deadline`, so a response
at the exact boundary loses to timeout. Zero-duration completed operations need
not advance virtual time. A virtual clock must be bridged into Effect's timing;
using native Effect time while bypassing the injected clock breaks equivalence.

Latch the first observed primary terminal condition. Once latched, later primary
failures cannot overwrite it. If several conditions are observable at the same
checkpoint and timestamp before latching, use this priority: human cancellation,
overall timeout, operation timeout, execution/validation failure, escalation,
success. Simultaneous execution failures use role order specification, builder,
code review, QA, then acquisition/gate; sibling cancellation never replaces its
originating failure. A previously latched condition survives a later cancellation
or timeout. Candidates must test their coordination boundary cases separately;
common tests allow legitimate independent reviewer completion ordering.

A review task owns its bounded transient retries. Its execution fails when it
returns a nonretryable failure, exhausts retries, times out, throws or returns
invalid output. At that point, immediately cancel unnecessary sibling review
work, including backoff waits, and await settlement. A transient attempt still
eligible for retry has not yet failed the review task; its sibling remains useful
while recovery is in progress. Never restart a cancelled sibling. Successfully
completed valid sibling results need no cancellation. No gates or delivery may
run while reviewer recovery remains unresolved. This task-level definition makes
bounded retries compatible with the rule that cancellation is never retried.

## Revision and escalation

A `blocker` or `major` finding, or any failed gate check, requires a revision.
`minor`/`info` alone permit readiness for human review. Feed all review findings
and each failed gate as a `major` finding (`Quality gate failed: NAME`) to the
next builder request. Keep the validated specification and issue unchanged.
Increment the revision number before the next builder. Re-run both reviews and
all quality gates for the new artifact; never recycle findings as its review.
After cycle 2 still needs changes, escalate with `reason: revision_limit` and the
unresolved blocking findings/check failures. Execution failures stop the workflow
instead of consuming a revision. No automatic approval or merge exists.

## Cleanup and delivery

Successful acquisition alone transfers ownership. Failed, thrown, timed-out or
cancelled acquisition must not leak a lease; the synthetic acquisition commits
ownership only if its signal is live. If successful transfer races cancellation,
record ownership and release it. Never release a lease that was not acquired.

Emit `workflow.stopping` with the primary outcome, cancel and join remaining work,
then call release exactly once with a **fresh cleanup signal**, independent of the
cancelled workflow signal. Apply the 50 ms cleanup deadline using the same clock.
Release failure, exception or timeout produces `cleanup_failed`, with an actionable
sanitized nonretryable failure and the original primary outcome retained. Do not
claim cleanup succeeded merely because a finalizer ran. A failed release leaves
synthetic ownership visibly unresolved. Publication is bounded by 1,050 ms.

Emit readiness only after successful cleanup and a ready primary outcome. Emit
exactly one final terminal event after cleanup status is known; emit nothing after
it. No new agent, gate, acquisition, revision or retry starts after primary stop.
Already started cancelled work may emit its final settlement before cleanup.

## Events and usage

Every event has run ID, contiguous zero-based sequence and nondecreasing monotonic
timestamp. Attempt events include unique operation ID, stage, attempt and revision.
Emit started before service invocation, finished after settlement, then independent
response validation (including invalid output), then subsequent stages. Every
started attempt has exactly one finish, including failure/timeout/cancellation.
Nonagent attempts use `usage: null`; agent attempts always use a `TokenUsage`, with
unavailable fields if no usage was supplied before interruption/exception.

Initial event is `workflow.started`; resource acquisition precedes agents;
validated specification precedes every builder; validated builder precedes both
reviewers; both validated reviews precede `reviews.completed` and gates. A retry
event follows the failed finish and precedes the next attempt by its exact delay
(unless interrupted). A revision event follows its findings/gates and precedes
the revised builder. Resource release begins after stop and all service settlement;
it has one finished event with confirmed success/failure. `delivery.ready` follows
successful release and precedes the terminal ready event.

Concurrent reviewer start/finish/validation events may interleave freely while
retaining those identities and causal relations. Do not assert a single total
reviewer order or require equal timestamps across candidates. Synchronous shared
event consumers are trusted and nonthrowing.

Aggregate usage once per actual agent execution attempt, including failed and
invalid responses, cancelled siblings, retries and revisions. Include available
usage returned at a deadline boundary even when that response cannot advance
the workflow. Usage from attempts that never return metrics stays unavailable.
Sum available
nonnegative safe integers by field. Cached input is part of input, never added to
input. If any contributing field is unavailable, that aggregate field is `null`;
also expose the known subtotal and missing sample count. Zero attempts gives
known zero totals. Never invent zero for an executed attempt without metrics.
Acquisition/gates/release consume no synthetic agent tokens. These numbers are
synthetic workflow usage, wholly separate from implementation-agent metrics.

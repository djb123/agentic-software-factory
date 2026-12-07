# Assignment 2F: shared driver coordination correction

Part of [Issue #11](https://github.com/djb123/agentic-software-factory/issues/11).
Recorded December 7, 2026. **Proposed correction; independent review and explicit
human approval remain required. Actual candidate reruns remain pending.**

## Foundation identities and preparation

- Original approved foundation: `5ac0b5b9d8faa75dd42220e202c882c0d62e831e`.
- The original checkout was clean on `main`; local HEAD and remote `main` both
  resolved to that exact SHA before creating `fix/11-shared-driver-coordination`.
- Corrected foundation: the delivery PR records the immutable final correction
  head SHA and hosted check SHAs after commit/push. Treat that exact commit as a
  proposed replacement baseline, subject to approval; a branch name is insufficient.
- Read Issue #11, repository standards, common experimental documents and the
  [frozen-foundation correction protocol](handoff.md#corrections-after-freeze).
  No sibling worktree, candidate branch, implementation or diagnostic source was
  inspected, modified, evaluated or resumed.

## Historical first trials

The human assignment reports that both independent, incomplete local candidates
passed **56 of 61** common cases and failed the same five:

1. Failed gate then successful revision.
2. Revision limit escalates.
3. Ordinary blocking findings trigger revision.
4. Cancellation during gate execution.
5. Cancellation during gate backoff prevents retry.

Both builders reported a shared-driver cause and stopped without changing shared
files. These remain historical reported results, not independently rerun candidate
results. This investigation verifies the shared coordination defect; it does not
attribute all candidate failures exclusively to that defect, rule out independent
candidate defects, change first-trial scores or establish a technology winner.

## Independent reproduction before correction

Extracted the existing `exercise` loop unchanged into the test-only
[driver](tests/driver.ts), preserving cancellation predicates, barrier release,
the second event-loop drain and clock advancement. The common harness delegates
to that same function, allowing direct tests without a substitute orchestrator.

Ran `npm test -- experiments/effect-bakeoff/tests/driver.test.ts` with Node
24.22.3/npm 11.19.1 before replacing the loop: **15 probes, 8 failed, 7 passed**.
Six failing probes exposed behavioral coordination defects:

- After revision 0's barrier opens, Promise continuations enter revision 1's
  reviews at time 0. They remain blocked while the driver advances to a separately
  scheduled 100 ms sentinel. The fragment finishes at 100 instead of 0. Both
  reviewer arrival orders reproduce this, as do three consecutive cycles and
  observable progress across event-loop turns. The sentinel observes the incorrect
  deadline advance; the fragment does not implement a workflow timeout result.
- After review release, the scripted 49 ms gate finishes without any recorded
  human cancellation. The pending-service cancellation predicate was not rechecked.
- After review release and a transient gate failure, a newly scheduled 10 ms wait
  completes before the failure-triggered cancellation predicate is rechecked.
  The probe detects retry eligibility; it does not implement a retrying candidate.

The other two failures concern the correction's tighter diagnostic/budget probes:
the old driver eventually rejects stalled work but lacks the specific stall
diagnostic, and its two drains per iteration permit 400 observed turns rather
than the corrected bound of 200 checkpoints. These are not additional reproduced
candidate failures. Seven timer/boundary probes already passed before correction.

## Root cause and corrected behavior

The old loop checked cancellation and opened eligible barriers, then drained
another event-loop turn and immediately advanced virtual time. That drain could
create new review arrivals, an active gate or a retry wait. Those conditions were
not checked before advancing to a deadline or service completion.

The corrected driver takes a fixture checkpoint, drains a full event-loop turn,
then checks all existing cancellation predicates and opens eligible review barriers.
It compares observable state before and after: observation/event/validation counts,
service status and settlement/abort ordinals, waiting review count, human signal,
and pending timer count/next deadline. In-place trace settlement and cancellation
are included, not just appended records. Any change requires another checkpoint
at the same virtual time. This repeats until an observed fixed point or settlement.

Only a stable checkpoint permits advancement to the next virtual timer or scheduled
human cancellation. An unfinished stable state with neither gets an actionable
stall error. All drains and advances consume the same existing finite budget of
200 checkpoints; progress cannot reset or escape it. This is observable progress,
not a fixed number of extra drains. The mechanism uses no candidate internals,
framework scheduler hook, native sleep, elapsed-time delay or new dependency.

At a timed human checkpoint the clock still resolves all due timers and then
delivers cancellation synchronously, before Promise continuations execute. The
driver does not latch or choose workflow outcomes. Existing cancellation/deadline
precedence, first-latched failure retention, independent cleanup and oracle rules
remain unchanged. Zero-duration clock waits still resolve through `advanceTo(now)`.

## Regression coverage and validation

[Driver regressions](tests/driver.test.ts) exercise real fixture service fragments
and the exact driver used by `exercise`. They cover new revision barriers in both
arrival orders; three immediate cycles; gate execution/backoff cancellation after
barrier release; progress across turns; ordinary and zero-duration timers; a lone
reviewer's deadline; a human checkpoint without a timer; agent-entry cancellation;
stalls without timers; continuous observable progress bounded by 200 checkpoints;
same-time human cancellation before response/deadline continuations in both timer
registration orders; 49/50/51 ms boundaries; and cancellation after a failure witness
while an independent cleanup wait completes. No fragment implements `RunWorkflow`,
registers a behavioral candidate or fabricates a passing workflow result.

`npm ci --cache .cache/npm` passed using the existing repository-local Node
24.22.3/npm 11.19.1; 137 packages were installed and 138 audited. The existing low
severity advisory and optional `fsevents` script-policy warning remain; dependencies
and script policy were not changed. `npm run check` passed strict type checking,
zero-warning lint, formatting, **148 tests across 11 files** (130 existing tests
plus 18 driver regressions), and the source-only build. Final exact-head hosted
Quality/CodeQL results are recorded in the delivery PR. Reproduce with Node
24/npm 11:

```sh
npm ci
npm run check
git diff --check
```

The original and corrected driver both drain Promise work through the neutral
event loop. A stable observed checkpoint does not prove quiescence of arbitrary
untracked native scheduler work; such schedulers remain outside the documented
driver contract. The bounded loop cannot preempt an infinite synchronous or
microtask loop; the test runner/process timeout remains a secondary failure bound.
Fixture fragments establish driver behavior, not whole-candidate conformance or
external containment. Existing advisory and execution-boundary limitations remain.

## Changed-file manifest

| File                                                                   | Change                                                         |
| ---------------------------------------------------------------------- | -------------------------------------------------------------- |
| [tests/driver.ts](tests/driver.ts)                                     | Extract and correct shared test-driver coordination            |
| [tests/harness.ts](tests/harness.ts)                                   | Delegate to corrected driver; preserve behavioral assertions   |
| [tests/driver.test.ts](tests/driver.test.ts)                           | Deterministic framework-neutral regression probes              |
| [foundation-correction.md](foundation-correction.md)                   | Defect, reproduction, identities, manifest and fairness record |
| [README.md](README.md)                                                 | Current correction status and evidence link                    |
| [testing.md](testing.md)                                               | Corrected coordination mechanism and verification limits       |
| [handoff.md](handoff.md)                                               | Link correction evidence and required review/reruns            |
| [../../docs/architecture.md](../../docs/architecture.md)               | Current experiment status and shared-driver scope              |
| [../../docs/engineering-journal.md](../../docs/engineering-journal.md) | Dated correction and validation entry                          |

All 61 common case definitions/expected outcomes, existing behavioral assertions,
public contracts, execution/retry/revision/deadline policy, scoring, dependency
versions, production source, Codex adapter/tests and quality gates are unchanged.

## Fairness and review handoff

Both candidates must receive the same approved corrected foundation and unchanged
common suite. No candidate knowledge guided the fix beyond the human-provided
shared-defect report. No candidate-specific timing or scheduler workaround was
introduced. Shared correction overhead is common test infrastructure and must be
reported identically for both; later benchmarks must use the same corrected driver.

Both builders already saw the defect and diagnostic context. Count this as a
shared-foundation correction and record the additional human intervention, changed
context and actual settings for each resumed trial. Keep the 56/61 first trials.
The independent reviewer and human must decide whether equivalent application and
reruns suffice or fresh starts are needed; this correction does not decide that.
Actual candidate reruns, candidate-specific defect review, comparative scoring,
architecture selection and any adoption ADR remain pending. Do not merge, close
Issue #11 or resume either candidate until independent review and explicit human
approval of the corrected baseline and follow-up conditions.

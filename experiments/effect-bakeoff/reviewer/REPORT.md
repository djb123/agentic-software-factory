# Assignment 3: comparative verification checkpoint

December 7, 2026. Part of [Issue #11](https://github.com/djb123/agentic-software-factory/issues/11).
**Stopped for independent review: one major correctness finding in Candidate B.**
This is an evidence checkpoint, not a completed architecture selection. Neither
implementation has been corrected. The preferred selective adoption direction is
conditional; the failed supplementary gate prevents recommending adoption now.
No proposed adoption ADR is issued at this checkpoint.

## Frozen collection and attribution

The original checkout was clean on `main`; HEAD, local main and origin/main were
all `a02166352da036d1b0c9bf0f2d60e917b84d2dc0`. Created
`experiment/11-comparative-evaluation` from that exact corrected foundation.
Collected only each candidate directory using `git restore --source=SHA`, then
staged the collection. `git diff --cached --exit-code SHA -- DIRECTORY` confirmed
each complete collected tree matches its submission exactly, including docs and
test tools. No candidate branch was modified or PR merged. The comparison commit
and hosted checks are identified in its draft PR, avoiding self-referential SHAs.

| Identity                                      | Candidate A                                                      | Candidate B                                                      |
| --------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| Frozen submission                             | `9bcbf4451d357a8f76569f844af838078119dc6f`                       | `1d7792426137b686f4fc7c2bf766464cd2353245`                       |
| Source PR                                     | [15](https://github.com/djb123/agentic-software-factory/pull/15) | [14](https://github.com/djb123/agentic-software-factory/pull/14) |
| Initial checkpoint                            | `72c474a5bc8a5d7165464db3cb7dbafa923ff73c`                       | `3db3be75ed4d27edf69a4b821fcc38d077d6b36c`                       |
| Checkpoint tag                                | `experiment-11-candidate-a-initial`                              | `experiment-11-candidate-b-initial`                              |
| Post-correction merge, before candidate edits | `b7723ab7829a1b813ee18ff574986c19255eb8b8`                       | `41ac5e9443b8ac792fee2ef5c5aaa36313f72613`                       |

Original foundation: `5ac0b5b9d8faa75dd42220e202c882c0d62e831e`.
Existing [A evidence](../conventional/EVIDENCE.md), [B evidence](../effect/README.md)
and [shared correction record](../foundation-correction.md) retain the histories;
this review does not reconstruct platform sessions or overwrite historical claims.

## Actual validation

Environment: repository-local Node 24.22.3, npm 11.19.1, macOS x64; Git 2.56.0
at the human-authorized `/opt/local/bin/git`. Git required scoped sandbox access
to its installed dynamic libraries; Node/npm required access to system OpenSSL
configuration. No software, global settings or repository configuration changed.
`npm ci --cache .cache/npm` passed: 137 installed, 138 audited; the existing low
severity advisory and optional fsevents script-policy warning remain.

The first combined `npm run check`, before adding reviewer tests, passed strict
typecheck, lint, formatting, **311 tests**, and build. Two performance tests were
intentionally skipped. This equals 148 foundation + 81 A + 82 B tests. Both
unchanged 61-case common registrations passed together.

The reviewer-owned [supplementary suite](supplementary.test.ts) uses only public
contracts, shared fixtures/trace and the corrected neutral driver. No candidate
private helper or framework scheduler hook determines expectations. Each run
checks settled calls, released ownership, removed abort listeners, zero timers,
contiguous events, correct run identity and no later activity after a 10,000 ms
virtual-time probe. The initial supplementary execution produced:

| Independent probe                                                     | A         | B        |
| --------------------------------------------------------------------- | --------- | -------- |
| Each review role's deadline vs simultaneous sibling execution failure | 2/2       | 2/2      |
| Successful code review vs terminal QA failure, both settlement orders | 2/2       | 2/2      |
| Unsolicited cancellation at each of four agent roles                  | 4/4       | **0/4**  |
| Thrown input validator, actionable sanitized nonretryable failure     | 1/1       | 1/1      |
| Three independent overlapping workflow executions                     | 1/1       | 1/1      |
| Total supplementary cases                                             | **10/10** | **6/10** |

The concurrent-run test checks success, transient retry and pre-cancelled runs
with distinct identities, attempt totals 4/5/0 and virtual completion times
0/10/0. These times are policy observations, not runtime measurements.
The two deadline probes stagger one review's retry to 10 ms, making its permanent
failure at 100 ms coincide with the other review's original 100 ms deadline.
Both select the expired operation. The response/failure probes settle both
Promises synchronously in either order; neither candidate reaches gates or ready.

Final `npm run check` passed typecheck, zero-warning lint and formatting, then
failed with **327 passed, four failed, two skipped** tests. All four failures are
the preserved R1 variants; the original 311 cases still pass. Because the aggregate
command stops at the failing test step, `npm run build` was run separately and
passed. `git diff --check` and staged whitespace/scope checks passed. Exact-head
hosted comparison results are recorded in the draft PR; a failing gate is never
skipped or described as passed.

Both candidate submissions' exact-head check-runs were independently read from
GitHub: Quality, both CodeQL analyses and the CodeQL result all completed with
success at the source SHAs above. Source evidence: A
[Quality](https://github.com/djb123/agentic-software-factory/actions/runs/47760063753),
[CodeQL](https://github.com/djb123/agentic-software-factory/actions/runs/47760062961);
B [Quality](https://github.com/djb123/agentic-software-factory/actions/runs/47759851449),
[CodeQL](https://github.com/djb123/agentic-software-factory/actions/runs/47759848847).
These earlier checks exclude the supplementary reviewer cases and cannot replace
validation of this comparison head.

## R1 — Major: unsolicited cancellation attributed to a human

- First seen: frozen B `1d7792426137b686f4fc7c2bf766464cd2353245`.
- Location: [B agent cancellation branch](../effect/workflow.ts), `agent`, where
  every `AgentExecution.status === "cancelled"` becomes a human terminal outcome.
- Reproduction: an independently traced agent returns
  `{ status: "cancelled", usage: knownUsage }` with a live signal and no prior
  stop. Run this at specification, builder, code review and QA with the same
  fixture for each candidate. The human AbortSignal remains live.
- Expected: actionable nonretryable failure identifying the originating role;
  no invented human cancellation. A produces `failed/unexpected_exception`.
- Actual B: `{ status: "cancelled", reason: "human" }` in all four cases.
  The four assertions are variants of **one root cause**, not four defects.
- Lifecycle observations passed before the terminal assertions: cleanup completed,
  ownership/timers/listeners were quiescent and no delivery occurred. No resource
  leak or unsafe delivery is claimed. The defect is terminal cause attribution.
- Resolution commit: none. Re-review status: outstanding. No correction attempted.

The frozen contract only allows `reason: "human"` for workflow cancellation;
the policy distinguishes human cancellation and sibling cancellation retaining
its originating failure. With neither source present, claiming human action is
unsupported. The exact fallback error code for unsolicited service cancellation
is not explicitly prescribed: this suite chooses `unexpected_exception` as the
existing actionable service-anomaly category. Independent review should confirm
that classification separately from the demonstrated false human attribution.
The stop decision does not depend on preferring that exact fallback code.

There is also an input-validation stage ambiguity: A labels a thrown issue
validator `specification`, B labels it `acquire`. `Stage` has no input-validation
member, and policy specifies validation before acquisition without assigning its
exception stage. Both return sanitized `unexpected_exception`, nonretryable,
with inspection guidance and no service calls. This is **not a confirmed second
defect**; the supplementary assertion deliberately does not prescribe its stage.
Response validation at a terminal sibling checkpoint is likewise not assigned a
strict total order here; failure retention, no gates and no delivery are required.

## Comparative observations and limits

A's explicit AbortController scope, timed service join, retry loop, review
completion arbitration and cleanup make ownership visible in ordinary TypeScript.
B expresses stages with typed Effect composition, `Effect.all`, retry schedules,
scoped cleanup and an injected Clock bridge. Both preserve independent public
contracts and run-local state. B still needs explicit Promise joining, synchronous
AbortSignal propagation, usage/late-ownership handling and custom terminal
arbitration. Structured concurrency does not remove those integration duties.
The cancellation branches show why a framework's error channel alone cannot
establish correct domain classification. No general framework reliability ranking
follows from one implementation finding.

B introduces a learning burden around services/layers, scopes, schedules, Effect
timing and interruption versus Promise settlement. A needs equivalent explicit
lifecycle reasoning. These are code-review observations, not measured developer
productivity. Future selective use would need demonstrable value from structured
concurrency, interruption, retry schedules, timeouts, typed failures or scoped
resources while keeping replaceable orchestration and framework-independent
public contracts. No framework types should leak to external adapters or ordinary
business logic. Production adoption still needs an approved ADR; the existing
Codex adapter remains unchanged. Provider adapters, configuration, policies,
knowledge management, CLI and UI have no default Effect adoption authorization.

Source counts were independently reproduced using the collected versioned
[A counting script](../conventional/measure-source.mjs) and
[B counting script](../effect/measure.ts), v1 tracked nonblank physical lines,
including comments/imports/braces. Their full per-file manifests remain unchanged.

| Source category                                 |     A |     B |
| ----------------------------------------------- | ----: | ----: |
| Implementation                                  |   464 |   529 |
| Private behavioral cases                        |    20 |    21 |
| Private test and measurement source lines       |   574 |   523 |
| Candidate documentation lines                   |   420 |   315 |
| Shared implementation, separately accounted     |   817 |   817 |
| Shared test/driver source, separately accounted | 3,490 | 3,490 |

No candidate-specific configuration changes or added direct runtime/dev packages,
additional package name/version pairs, peers, optional packages or lock entries.
`npm ls --all --json` succeeded; inventory stays in ignored cache. Effect was
preinstalled for fairness but B's imports still carry dependency implications:
the [verified foundation evidence](../dependency-verification.md) records exact
4.2.1, zero consumer transitive dependencies, MIT plus third-party notices, and
79,001,483 unpacked bytes. A does not import Effect. No package disk figure is
an import, memory or production bundle measurement. No production bundle exists.

The human-approved Assignment 3 refinement **defers workflow runtime benchmarks,
import timing and RSS measurements**, departing from the original 500-sample and
fresh-process methodology. None ran. Runtime/dependency rubric score and weighted
total are **unavailable**; incomplete categories are never normalized. Reliability
and lifecycle anchors requiring all targeted gates cannot be awarded to B.
Other numerical scores are deferred at the mandatory stop rather than assigning
unsupported values from descriptive evidence. No winning benchmark, conclusive
superior reliability, statistically significant result or completed weighted
comparison is claimed.

## Correction histories, interventions and retrospective

Both preserved blocked trials were 56/61; both passed 61/61 immediately after
the independently reviewed shared correction, before candidate changes. The
shared driver advanced virtual time before rechecking newly eligible review
barriers/cancellation. Its independent service-fragment reproduction justified
correcting common infrastructure, with equivalent resumption approved by the
human. This is distinct from candidate defects and does not erase earlier trials.

A records an original TS2367 failure; resumed typing/acceptance/arbitration work;
two failing private response/failure probes; and 15 local measurement-tool lint
errors, corrected before final submission. B preserves an earlier 29/61 local
run and environment-type/retry-event corrections before reaching the 56/61
blocked checkpoint, then private human-abort/finish-status, deadline arbitration
and reverse-settlement corrections after resumption. These are **local correction
batches**, not automatically post-submission substantive correction cycles.
R1 is the first finding from this comparative assignment and remains unresolved.

Human evidence reports initial elapsed intervals A 5m29s / B 7m7s; resumed
tool-observed preparation intervals A 13m33s / B 11m3s are not active time.
Actual implementation input/cached-input/output tokens and platform active
duration remain unavailable. Synthetic success usage is separately 40 input,
8 cached input (already within input), 12 output over four attempts. No monetary
cost is inferred. Existing evidence records one shared-blocker human intervention
for both and no additional candidate implementation guidance. This assignment's
tooling interruption and explicit human Git authorization are environment support,
not candidate implementation guidance. No subagents were used in this assignment.

Independent implementation sessions, frozen contracts and a shared oracle made
comparison meaningful, but the common suite missed R1. Independent review must
add targeted boundary evidence rather than assume a common pass proves complete
correctness. Preserve checkpoints and immutable source attribution so assignments
can resume without losing failed trials. Classify shared infrastructure failures
independently, apply approved recovery equally, and retain diagnostic/context
differences as fairness limitations. Record a few reusable lessons rather than
promoting every experimental mechanism into policy. Usage limits and engineering
effort justify the approved benchmark deferral; they never justify hiding a
correctness failure or inventing measurements.

One resumed trial per candidate, model nondeterminism, unavailable exact settings,
different retained contexts, unverified sibling-read enforcement, and the Node
24 patch difference between implementations and this review limit conclusions.
Cooperative in-memory services and synthetic leases do not establish containment
of arbitrary Promises, OS processes, credentials, network or resource quotas.
Effect interruption establishes neither OS process containment, distributed
durability nor security isolation. Production architecture is still a proposal
for a later explicit human decision, separate from experimental observations.

## Reproduce and review handoff

With Node 24/npm 11 and working Git:

```sh
npm ci
npm run check
npm test -- experiments/effect-bakeoff/reviewer/supplementary.test.ts --reporter=verbose
git diff --check
```

Expected at this checkpoint: common/private/foundation cases remain passing;
four B unsolicited-cancellation supplementary variants fail. Keep those failures
visible. Independent review should assess R1 and its classification ambiguity,
then obtain a separate human-authorized correction/resumption assignment if
needed. Do not modify frozen candidates, merge, close Issue #11, approve adoption
or implement production orchestration from this checkpoint.

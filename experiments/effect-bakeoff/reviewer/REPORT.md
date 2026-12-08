# Assignment 3: comparative evaluation and R1 correction

December 7, 2026. Part of [Issue #11](https://github.com/djb123/agentic-software-factory/issues/11).
**Final decision: Option A, conventional TypeScript for the initial production
orchestration engine, explicitly approved by the human maintainer.**
Independent review confirmed R1 at the preserved failed comparison commit
`b40956dadea57e9eaf10c403308d7497bddbfa74`. The maintainer then authorized one
narrow correction to B on the comparison branch only. Both candidates now pass
all common and supplementary cases. After reviewing that evidence, the maintainer
selected conventional TypeScript instead of the earlier selective Effect proposal.
The [accepted ADR](../../../docs/adr/0004-conventional-typescript-orchestration.md)
records the approval and rationale. This decision does not change experimental
results or establish universal reliability or performance superiority. Independent
final PR review and human merge approval remain outstanding.

## Frozen collection and attribution

The original checkout was clean on `main`; HEAD, local main and origin/main were
all `a02166352da036d1b0c9bf0f2d60e917b84d2dc0`. Created
`experiment/11-comparative-evaluation` from that exact corrected foundation.
Collected only each candidate directory using `git restore --source=SHA`, then
staged the collection. `git diff --cached --exit-code SHA -- DIRECTORY` confirmed
each complete collected tree matches its submission exactly, including docs and
test tools. That exact collection remains available at `b40956d`; the current
comparison contains only the authorized R1 implementation delta in B. No candidate
submission branch was modified or PR merged. The corrected comparison commit
and hosted checks are identified in [draft PR #16](https://github.com/djb123/agentic-software-factory/pull/16),
avoiding self-referential SHAs.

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

The original comparison's `npm run check` passed typecheck, zero-warning lint and formatting, then
failed with **327 passed, four failed, two skipped** tests. All four failures are
the preserved R1 variants; the original 311 cases still pass. Because the aggregate
command stops at the failing test step, `npm run build` was run separately and
passed. `git diff --check` and staged whitespace/scope checks passed. Exact-head
hosted comparison results are recorded in the draft PR; a failing gate was never
skipped or described as passed.

After the independently confirmed R1 correction, the **unchanged supplementary
suite passed 20/20**, A 10/10 and B 10/10. `npm run check` then passed typechecking,
zero-warning lint, formatting, **331 tests**, and build; the two performance tests
remain intentionally skipped. `git diff --check` passed. Existing genuine human,
sibling, operation/overall timeout and first-latched outcome cases still pass.
The four original failures remain reproducible at `b40956d`; they were corrected
in implementation, not removed or weakened. Final-head hosted Quality and CodeQL
evidence is recorded separately in PR #16.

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
- Original location: [B agent cancellation branch](https://github.com/djb123/agentic-software-factory/blob/b40956dadea57e9eaf10c403308d7497bddbfa74/experiments/effect-bakeoff/effect/workflow.ts), `agent`, where
  every `AgentExecution.status === "cancelled"` becomes a human terminal outcome.
- Reproduction: an independently traced agent returns
  `{ status: "cancelled", usage: knownUsage }` with a live signal and no prior
  stop. Run this at specification, builder, code review and QA with the same
  fixture for each candidate. The human AbortSignal remains live.
- Expected: actionable nonretryable failure identifying the originating role;
  no invented human cancellation. A produces `failed/unexpected_exception`.
- Original B: `{ status: "cancelled", reason: "human" }` in all four cases.
  The four assertions are variants of **one root cause**, not four defects.
- Lifecycle observations passed before the terminal assertions: cleanup completed,
  ownership/timers/listeners were quiescent and no delivery occurred. No resource
  leak or unsafe delivery is claimed. The defect is terminal cause attribution.
- Resolution: the R1 correction commit identified in PR #16, a descendant of the
  preserved failed comparison. Independent confirmation of the finding and human
  correction authorization are recorded in this assignment; correction re-review
  remains outstanding.

The frozen contract only allows `reason: "human"` for workflow cancellation;
the policy distinguishes human cancellation and sibling cancellation retaining
its originating failure. With neither source present, claiming human action is
unsupported. The exact fallback error code for unsolicited service cancellation
is not explicitly prescribed: this suite chooses `unexpected_exception` as the
existing actionable service-anomaly category. Independent review should confirm
that classification separately from the demonstrated false human attribution.
The original stop decision did not depend on preferring that exact fallback code.
Independent review confirmed R1; the maintainer explicitly resolved the fallback
classification as role-specific, sanitized, nonretryable `unexpected_exception`.
The corrected branch returns the existing `checkpoint()` outcome when present,
otherwise that failure with a fixed instruction to inspect the injected agent
service. Existing operation/failure arbitration remains in control of latching;
no new scope, retry, timer or abstraction was added. Genuine human cancellation,
originating sibling failures and expired deadlines retain their existing priority.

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
business logic. Any future Effect adoption needs a new approved decision; the existing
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

These are the **frozen submission** measurements, preserved without rewriting
either candidate's evidence. The corrected B implementation is 534 nonblank
physical lines, five more than submitted B; A remains 464. The same unchanged v1
counting scripts reproduce the distinction. No private case or reviewer assertion
was added or changed during the correction.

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
total are **unavailable**; incomplete categories are never normalized. The
following reviewer judgments apply the [original anchors](../evaluation.md) to
the final comparison, retaining the original major finding and correction history:

| Category (weight)                        |           A | Corrected B | Evidence and anchor limitation                                                                                                                                                                                                               |
| ---------------------------------------- | ----------: | ----------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reliability/correctness (25%)            |           4 |           3 | Both common and targeted suites pass; A has no major comparative finding. B required R1 correction, precluding the only-minor-first-review condition for 4.                                                                                  |
| Readability/maintainability (25%)        |           3 |           3 | Typed boundaries and traceable stage responsibilities in both; explicit concurrency vs Effect/Promise bridging tradeoffs above. No policy-change demonstration supports 5.                                                                   |
| Agent implementation effectiveness (20%) |           4 |           3 | A required no post-submission implementation correction or human implementation guidance. B has one confirmed substantive correction cycle and one human intervention specifying its classification; shared-driver intervention is separate. |
| Concurrency/resource lifecycle (15%)     |           4 |           3 | Common lifecycle, targeted races, existing late-transfer/backoff tests and quiescence pass. Conservatively retain B at 3 because R1 affected cancellation semantics, despite no leak.                                                        |
| Testability/observability (10%)          |           4 |           4 | Injected services/clock, common event/usage evidence, focused private cases and equal reviewer probes diagnose boundaries without raw exception payloads. Broader event-only diagnosis is not established for 5.                             |
| Runtime/dependency overhead (5%)         | unavailable | unavailable | Wall/import/RSS evidence explicitly deferred; package accounting cannot substitute.                                                                                                                                                          |
| Weighted total                           | unavailable | unavailable | Missing category is neither imputed nor normalized away.                                                                                                                                                                                     |

These are conservative evidence-supported anchor judgments, not experimental
measurements or a numeric technology ranking. Corrected B is evaluated separately
from its failed original submission; independent re-review may disagree. No winning
benchmark, conclusive superior reliability, statistically significant result or
completed weighted comparison is claimed.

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
R1 is the first finding from this comparative assignment. Its independent
confirmation led to **one additional substantive post-submission correction
cycle**, only on the comparison branch. The maintainer's precise fallback
classification counts as one candidate-specific human implementation intervention,
separate from shared-foundation recovery and tooling support. Passing correction
checks do not retroactively make B's first comparative review a pass.

Human evidence reports initial elapsed intervals A 5m29s / B 7m7s; resumed
tool-observed preparation intervals A 13m33s / B 11m3s are not active time.
Actual implementation input/cached-input/output tokens and platform active
duration remain unavailable. Synthetic success usage is separately 40 input,
8 cached input (already within input), 12 output over four attempts. No monetary
cost is inferred. Existing evidence records one shared-blocker human intervention
for both and no additional candidate implementation guidance. This assignment's
tooling interruption and explicit human Git authorization are environment support,
not candidate implementation guidance. The later R1 instruction is the separate
implementation intervention counted above. No subagents were used in this assignment.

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
durability nor security isolation. These experimental observations remain
separate from the explicit human architecture decision recorded below.

## Final architectural decision and earlier recommendation

The maintainer explicitly approved **A: conventional TypeScript for the initial
production orchestration engine**, in the "Final Architecture Decision — Issue
#11" instruction after reviewing PR #16 at
`6d47903330907c0a4bd598ffc5227f4e5b97581e`. Both approaches pass the final equal
behavioral checks. Conventional TypeScript scored higher in several independent
review categories, while Effect needed one additional post-submission correctness
correction. No demonstrated net engineering advantage from Effect outweighed
maintainer familiarity, readability and reduced framework coupling for this engine.
The original scores and correction histories above are unchanged; the missing
overhead category and weighted total remain unavailable.

The earlier recommendation was **C: selective internal Effect**, reflecting the
maintainer's initial preference and compatibility with framework-independent
contracts. That proposal is preserved at `6d47903`, including its
[original ADR](https://github.com/djb123/agentic-software-factory/blob/6d47903330907c0a4bd598ffc5227f4e5b97581e/docs/adr/0004-selective-effect-orchestration.md).
Review of the completed evidence changed the human preference: passing both
implementations was insufficient to justify the additional framework coupling
without a demonstrated engineering gain. This is a revised architecture judgment,
not a revision to test results, scores or experimental methodology.

Preserve framework-independent orchestration contracts, conventional provider
boundaries and a replaceable implementation. Effect remains an evaluated
alternative for future selective use. Reconsider if complex execution graphs,
recurring concurrency or cancellation defects, increasingly complicated resource
lifecycles, or excessive retry/recovery duplication demonstrate a concrete need.
Those triggers require focused evidence and explicit human approval, not automatic
adoption. Keep exact Effect 4.2.1 solely as an experimental dev dependency to
reproduce this experiment; introduce no production imports.

The [accepted ADR 0004](../../../docs/adr/0004-conventional-typescript-orchestration.md)
records this direction and explicit approval. It authorizes no production
implementation in this PR. Benchmarks remain deferred; no runtime superiority or
complete numeric ranking is inferred.

## Reproduce and review handoff

With Node 24/npm 11 and working Git:

```sh
npm ci
npm run check
npm test -- experiments/effect-bakeoff/reviewer/supplementary.test.ts --reporter=verbose
git diff --check
```

Expected at the corrected head: **331 passing tests and two skipped performance
tests**. At preserved `b40956d`: 327 pass, four R1 failures and two skips, also
reproduced by [hosted Quality](https://github.com/djb123/agentic-software-factory/actions/runs/47976400640/job/147174719744);
its [CodeQL checks](https://github.com/djb123/agentic-software-factory/actions/runs/47976398149)
passed. Both histories remain available. Human architecture approval now selects
Option A; stop for independent final review of this documentation update. Do not merge, close Issue #11,
promote Effect dependencies or implement production orchestration from this PR.

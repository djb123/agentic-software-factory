# Evaluation rubric and reproducible measurements

Define criteria before either implementation. No comparative scores or measurements
are available yet. An independent reviewer and human maintainer evaluate evidence
separately from builder self-review. The frozen common suite is the reference.

## Mandatory gates (independent of scores)

Both candidates must pass every mandatory scenario and its applicable shared
variants, plus `npm run check`, with strict compiler/lint/dependency policies
unchanged. They must preserve common public contracts and match event, retry,
revision, timeout, cancellation, resource and metric invariants. Confirm zero
post-terminal work, bounded concurrency, explicit cleanup failures and unchanged
Codex adapter behavior. Run the same suite on the exact commits being compared.

Fail the gate for a missing scenario, escaped failure, retry/cycle limit violation,
leaked resource/listener/timer, missed sibling cancellation, fabricated usage,
unauthorized external action, changed expectation or weakened quality check.
An unexecuted scenario is **pending**, not pass. A blocked environment is
**unavailable**, not a failed implementation. A candidate with a mandatory failure
cannot win through weighted scoring; report findings and corrections first.

## Scoring anchors

Use integers 1–5 with evidence links, against these anchors rather than relative
preference. An unsupported score is **unavailable**, never zero. Score the reviewed
final implementation; also preserve first-attempt failures and correction history.

| Category (weight)                        | 1                                                                                             | 2                                                                                                          | 3                                                                                                         | 4                                                                                                                                        | 5                                                                                                                                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reliability and correctness (25%)        | Repeated terminal/outcome or validation violations; failures escape                           | Main path works but several boundary failures need substantial correction                                  | All common gates pass after corrections; remaining risk is documented                                     | Gates and targeted race/input tests pass; explicit errors and invariants are easy to audit; only minor first-review findings             | Level 4 plus independently confirmed race/deadline/late-result robustness with no major correctness findings on first review                                                      |
| Readability and maintainability (25%)    | Reviewer cannot trace stage/error ownership; pervasive unsafe casts or hidden control flow    | Control flow traceable with substantial duplication, coupling or unexplained framework machinery           | Clear responsibilities, typed boundaries and straightforward stage flow; documented tradeoffs             | Retry/cancellation/cleanup ownership is locally understandable, minimal duplication; reviewer can explain a revision without author help | Level 4 plus reviewer demonstrates a small policy change locally and reversibly without redesign, new abstractions or contract changes; no material maintainability finding       |
| Agent implementation effectiveness (20%) | Incomplete or repeated unauthorized/majorly incorrect work; extensive rescue                  | Completes with at least three substantive correction cycles or multiple human implementation interventions | Completes with one or two substantive correction cycles and at most one human implementation intervention | No human implementation intervention; at most one substantive correction cycle; requirements followed                                    | First submitted implementation satisfies gates and independent review without substantive corrections or human implementation intervention                                        |
| Concurrency and resource lifecycle (15%) | Unbounded work, leak, or missed cancellation/cleanup                                          | Several race/lifecycle corrections needed; ownership ambiguous                                             | All common lifecycle gates pass, explicit ownership/cancellation and known limits                         | Level 3 plus independent race/late-acquisition/backoff tests; no major lifecycle review finding                                          | Level 4 plus reviewer can trace cancellation through every scope and independently confirms bounded cleanup without relying on framework claims; no lifecycle correction required |
| Testability and observability (10%)      | Real services required, fabricated metrics, or causally unusable events                       | Some injectable services but hidden time/global state or incomplete event identity                         | Unchanged suite runs deterministically; injectable boundaries and required events/usage present           | Focused extra tests catch candidate-specific boundaries; all attempts diagnosable without raw payloads; low setup burden                 | Level 4 plus independent reviewer reproduces failure diagnosis from events and instrumentation alone and verifies no service/timer/listener leakage                               |
| Runtime and dependency overhead (5%)     | Verified resource use exceeds experimental bounds or unjustified additional services/packages | Reproducibly >4× baseline workflow wall time or import RSS delta; no documented necessity                  | Reproducibly ≤4× baseline wall time and import RSS, dependency closure/licensing accounted for            | Reproducibly ≤2× baseline wall time and import RSS, minimal justified dependency additions                                               | Reproducibly ≤1.2× baseline wall time and import RSS, no unexplained dependency or initialization overhead                                                                        |

For overhead, the reference is an empty-runner harness/import baseline measured
with the same Node process and instrumentation, **not the other candidate**.
Require both wall-time and memory evidence; state the ratio denominator, and if
near-zero/noisy baseline makes a ratio unreliable, mark this category unavailable
and report raw values. No score can be inferred from disk size alone. The rubric's
thresholds are experimental judgement, not universal production targets.

Weighted total = `sum(weightPercent * score / 100)`, on a 1–5 scale. Publish it only
when all six scores have evidence and mandatory gates pass. With missing evidence,
show available category scores and mark the total unavailable; do not normalize
away missing categories or impute scores. Preserve reviewer disagreement and human
decision separately.

## Source and dependency accounting

Measure the reviewed candidate commit with `git ls-files` and a recorded file
manifest. For every tracked UTF-8 TypeScript/JavaScript implementation file, count
nonblank physical lines, including comments/imports/braces. Do not attempt to
parse away comments differently between frameworks. Count candidate production
logic and private helpers under its directory as implementation; count
`*.test.ts`, test-only helpers and benchmarks as test source. Report candidate
documentation lines separately. Exclude empty lines, generated files, lockfiles,
package distributions, build/cache output and declaration files generated by tools.
Report shared source/test lines separately and identically for both, never fold
them into one candidate's apparent size. Identify candidate-specific config changes
and their lines separately. Keep the manifest and counting script/version in the
comparative evidence so another reviewer can repeat it. Fewer lines alone do not
establish readability or quality.

Run `npm ls --all --json` and inspect manifest/lockfile changes against the approved
foundation SHA. Report added direct runtime/dev dependencies, unique package
name/version pairs in the candidate's additional closure, licenses, peers,
optional-platform packages and lockfile entries separately. Effect is preinstalled
in both foundations for fairness; attribute its exact package size and imported
runtime/init cost to B's use rather than falsely saying both introduced zero cost.
Candidate A must not import it. Do not install unapproved helpers or framework
plugins. Report tarball bytes, unpacked bytes and actually loaded module/RSS
measurements separately; shared dev tools are not candidate runtime dependencies.
No production bundle exists, so do not invent a production bundle measurement.

## Runtime procedure

Run after correctness gates, on a quiet machine with the same OS/architecture,
CPU/power mode, Node 24 patch, npm 11 patch and lockfile. Record versions, commits,
command, workload, measurement boundaries and any concurrent work. Use separate
fresh Node/Vitest processes per candidate/block; never measure one after importing
both candidates into the same process. Alternate A/B then B/A block order to
reduce warm-cache and thermal bias. Record raw samples, not just averages.

1. Use the unchanged success workload, deterministic known usage and identical
   injected virtual clock/review barrier. Measure wall time using
   `performance.now()` immediately before the `RunWorkflow` call until its result
   settles after cleanup, excluding rig construction and assertion processing.
   Include the common deterministic driver's event-loop scheduling/clock advances.
   Report this as **workflow wall time under the synthetic driver**, not pure
   orchestration CPU time or production/network latency.
2. In each process perform 10 unreported warm-up executions, then 100 measured
   executions sequentially; repeat five blocks (500 measured samples/candidate).
   All results still undergo the same assertions after the measurement boundary.
   Never run the two candidates concurrently. Do not discard outliers selectively.
3. Publish raw milliseconds, median, p95 using nearest-rank, min/max, arithmetic
   mean and sample standard deviation. Report block medians and variation; the
   small experiment does not establish statistical significance.
4. Separately measure fresh-process module import time and RSS: record
   `process.memoryUsage().rss` immediately before and after awaited module import,
   using the same harness preload and an empty ESM module baseline; repeat 20
   fresh processes per candidate, alternating order. Record absolute RSS and delta,
   Node flags and GC policy. Use no forced GC unless applied to all measurements.
5. Repeat the bounded retry and one-revision workloads as secondary measurements
   with the same 10/100/five-block rule. Keep workload distributions separate.
   Virtual durations are policy evidence, never claimed as measured wall times.

The candidate session supplies a small test-local benchmark using the real
`RunWorkflow` and the same rig/driver. Proposed executable benchmark commands and
sample outputs must be reviewed for equivalent boundaries before timing begins;
the foundation provides no fabricated runtime samples or candidate benchmark.
If native scheduler draining or machine conditions differ materially, mark runtime
comparison unavailable and explain, rather than changing a candidate's workload.

## Review, correction and implementation metrics

| Severity      | Definition and examples                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Critical      | Unauthorized external execution/disclosure or unsafe delivery/approval bypass; stop evaluation                         |
| Major         | Mandatory behavior failure, resource leak, unbounded work, incorrect terminal/usage or material maintainability defect |
| Minor         | Local maintainability/test clarity issue without a mandatory behavior violation                                        |
| Informational | Optional suggestion or question requiring no correction                                                                |

Log independent findings with identity, severity, location, first-seen commit,
resolution commit and re-review status. Do not count duplicate reports of one root
cause as independent defects. UI and UX reviews remain separate if future work
adds an interface; this experiment has none.

A substantive correction cycle is a submitted implementation revised in response
to failed acceptance tests, independent review or human implementation correction.
Count one cycle per resubmission addressing a batch of findings, retain individual
findings and pre-submission local failed-check counts separately. Cosmetic
formatting is recorded but not substantive. A human intervention is an unplanned
human instruction supplying implementation guidance, correcting scope or resolving
a blocker; record trigger and effect. Initial equivalent assignment, planned
approval/review and neutral status requests are not implementation interventions.
Count shared-foundation corrections separately and flag their fairness impact.

Use platform-provided implementation start/end timestamps and actual agent token
telemetry only when reliably retrievable. Separate active duration, wall duration,
waits and human response gaps where available; do not reconstruct active time from
commit timestamps. Record model/version/reasoning, tools, approval policy, context
and documentation conditions; if not exposed, mark unavailable. Keep input,
cached input and output tokens separate, identify whether totals cover tool calls
or retries, and never infer subscription monetary cost. Actual implementation
metrics are not the synthetic `TokenUsage` emitted by fixtures.

## Bias and limitations

One trial per candidate, different session context, model nondeterminism, reviewer
framework familiarity, learning/order effects, warm caches, scheduler/runtime
bridges, shared fixture bugs and differing tool/documentation access can all bias
results. Document deviations and interventions. Frozen shared validators and
policy simplify the workload and may favor neither real-world error model.
The common Promise boundary necessarily requires an Effect adapter; account for
that integration work transparently. Both may share a defect undetected by the
oracle. Synthetic token metrics, cooperative cancellation and in-memory leases
cannot establish model cost, OS process containment, production durability,
security, distributed execution or long-term maintainability. Missing evidence
stays unavailable. No winning technology is selected by this foundation.

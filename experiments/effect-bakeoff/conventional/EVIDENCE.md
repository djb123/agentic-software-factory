# Candidate A implementation evidence

Part of [Issue #11](https://github.com/djb123/agentic-software-factory/issues/11),
Assignment 2A and the December 7, 2026 authorized resumption. Candidate-only
implementation; no comparative evaluation, score, winner or adoption ADR.

## Identities and intervention

| Identity                                                          | Immutable SHA                              |
| ----------------------------------------------------------------- | ------------------------------------------ |
| Original approved foundation                                      | `5ac0b5b9d8faa75dd42220e202c882c0d62e831e` |
| Initial local checkpoint, tag `experiment-11-candidate-a-initial` | `72c474a5bc8a5d7165464db3cb7dbafa923ff73c` |
| Approved corrected foundation, correction PR #13                  | `a02166352da036d1b0c9bf0f2d60e917b84d2dc0` |
| Maintainer's post-correction candidate merge / resumption HEAD    | `b7723ab7829a1b813ee18ff574986c19255eb8b8` |

The delivery PR records the exact final candidate commit and exact-head hosted
Quality/CodeQL links after commit/push. Its own final SHA cannot be embedded in a
committed file without changing that SHA. No final-head result is inferred from
an earlier commit's checks.

The assigned branch is `spike/11-candidate-a`; the existing checkout was clean at
both starts. Before resuming, `git merge-base --is-ancestor` confirmed the corrected
foundation is an ancestor, and all tracked differences were confined to
`experiments/effect-bakeoff/conventional/`. No branch/worktree was created.
The maintainer checkpointed the initial work and merged the reviewed correction.

The initial shared-driver defect caused an explicit stop. The human coordinated
independent reproduction, review, corrected foundation and authorized resumption:
one shared-foundation interruption/intervention, distinct from candidate-specific
implementation guidance. No additional human implementation intervention occurred.
The original diagnostic source/results remain available at the checkpoint tag;
current diagnostics require the corrected driver's expected outcomes.

## Check history and corrections

| Phase                                                             | Actual result                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Initial installation                                              | Restricted registry DNS `ENOTFOUND`; network-enabled retry installed 137 packages and audited 138; one low-severity existing advisory and optional `fsevents` script warning.                                                                                                                                                                                                                  |
| Initial candidate checks                                          | Pre-install typecheck failed because `tsc` was unavailable. Post-install typecheck and `npm run check` failed on TS2367 at final readiness. Common behavioral suite: **56 passed, 5 failed**.                                                                                                                                                                                                  |
| Initial stop                                                      | Five driver-dependent failures, documented in historical `BLOCKER.md`; no shared edits or candidate delivery.                                                                                                                                                                                                                                                                                  |
| Controlled post-correction rerun, before any implementation edits | **61 passed, 0 failed**, complete common suite against the preserved implementation and corrected foundation. This is separate from 56/61 and does not imply static checks passed.                                                                                                                                                                                                             |
| Resumed implementation corrections                                | Fixed TS2367 by reading closure-mutated primary state through a typed getter; replaced the response assertion with generic acceptance; added explicit same-checkpoint review ordering; replaced obsolete expected-failure diagnostics with positive regressions; added focused private tests.                                                                                                  |
| Resumed installation                                              | `npm ci --cache .cache/npm` passed, 137 packages installed; existing optional `fsevents` script warning. This invocation supplied no audit summary; it is not evidence of a clean audit.                                                                                                                                                                                                       |
| First resumed complete check                                      | `npm run check` passed typecheck, zero-warning lint, formatting, **227 tests in 14 files**, and TypeScript build, before optional measurement instruments were added.                                                                                                                                                                                                                          |
| Measurement tooling correction                                    | Subsequent check passed typecheck but failed lint with **15 no-undef errors** in two new `.mjs` scripts. Added explicit Node imports for process, URL, performance and console; no lint configuration changed.                                                                                                                                                                                 |
| Additional private race regression                                | Two of 15 coordination tests failed: a valid code-review response was consumed at a checkpoint with a known terminal QA execution failure. Prioritized known terminal execution failures before response consumption, while retaining role order among simultaneous execution failures.                                                                                                        |
| Final checks                                                      | `npm run check` passed strict typecheck, zero-warning lint, formatting, **229 tests in 14 passing files**, and the TypeScript build. One additional benchmark test/file was intentionally skipped because comparative timing is not authorized. All **61 common + 20 private behavioral cases** passed. `git diff --check` passed; scoped formatting and final staged-file review also passed. |

The initial five failed case names and timelines are preserved in `BLOCKER.md`.
No failed result was erased or retrospectively described as a candidate pass.
These were local validation/correction batches before candidate submission;
independent candidate review and any post-submission correction cycles are pending.
No independent candidate findings have been issued in this implementation session.

## Implementation and acceptance

The complete flow is approved synthetic issue → independently validated
specification → independently validated builder → concurrent validated code
review/QA → deterministic gates → bounded revision or escalation. Shared policy
values and all 61 expected outcomes are unchanged. See `README.md` for coordination,
ownership, exception sanitation, usage decisions and known limits.

| Assigned requirement                                                              | Evidence/status                                                                                                         |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Conventional TypeScript `runWorkflow`, injected dependencies, no Effect/framework | `workflow.ts`; strict checks and scoped import review.                                                                  |
| All 16 mandatory scenario IDs and 61 frozen variants                              | Every case result below; original and controlled rerun results retained separately.                                     |
| Retry classification/bounds, revision/deadline/cancellation rules                 | Unchanged common oracle plus private backoff, signal and race tests.                                                    |
| Concurrent reviewers, failure cancellation and joining                            | Common per-revision interval evidence; private reverse-completion-order, validator-exception and sibling-backoff tests. |
| Exactly-once owned cleanup and retained primary outcome                           | Common acquisition/cleanup evidence; private late-transfer and 49/50/51 ms cleanup tests.                               |
| Events, identities, usage and no post-terminal activity                           | Common independently traced services/validation and post-return probe; private listener/timer checks.                   |
| Corrected driver diagnostics                                                      | Five positive regressions; original rejection probes preserved in Git history.                                          |
| Source/dependency and implementation telemetry                                    | Accounting and limits below; no fabricated actual usage or performance.                                                 |
| Frozen foundation, production and existing tests preserved                        | Diff restricted to candidate directory; manifest/lockfile unchanged.                                                    |
| Draft PR and final-head Quality/CodeQL                                            | Exact identities/links recorded in delivery PR; independent review remains required.                                    |

## Source and dependency accounting

Source accounting uses `measure-source.mjs` v1 against `git ls-files`, counting
nonblank UTF-8 physical lines including comments/imports/braces. Candidate runtime
logic is `workflow.ts`; private tests/helpers, benchmarks and measurement scripts
are test source. Documentation is separate. Shared source/tests are reported
separately and are not attributed to the candidate. No generated build/dependency
files, lockfiles or configuration are counted. The PR identifies the exact measured
final commit. Run the script against that head to reproduce every file and total.

| Changed candidate file        | Classification                    | Nonblank lines |
| ----------------------------- | --------------------------------- | -------------- |
| `BLOCKER.md`                  | candidateDocumentation            | 101            |
| `EVIDENCE.md`                 | candidateDocumentation            | 215            |
| `README.md`                   | candidateDocumentation            | 104            |
| `benchmark.test.ts`           | candidateTestsAndMeasurementTools | 61             |
| `coordination.test.ts`        | candidateTestsAndMeasurementTools | 338            |
| `driver-reproduction.test.ts` | candidateTestsAndMeasurementTools | 18             |
| `empty.mjs`                   | candidateTestsAndMeasurementTools | 1              |
| `import-probe.mjs`            | candidateTestsAndMeasurementTools | 38             |
| `measure-source.mjs`          | candidateTestsAndMeasurementTools | 45             |
| `test-support.ts`             | candidateTestsAndMeasurementTools | 70             |
| `workflow.test.ts`            | candidateTestsAndMeasurementTools | 3              |
| `workflow.ts`                 | candidateImplementation           | 464            |

Candidate implementation: **464** nonblank lines. Candidate
private test/measurement source: **574**. Candidate documentation: **420**.
Shared source: **817** across six files; shared tests/helpers/driver/scenarios:
**3,490** across nine files. Candidate configuration changes: **0**. These are
physical-line measurements, not quality or readability scores. The full shared
file manifest and per-file counts are emitted by the same script.

`npm ls --all --json` completed successfully; its local inventory stays ignored in
`.cache/candidate-a-dependencies.json`. Manifest/lockfile differences from the
corrected foundation are empty. Added direct runtime dependencies: **0**; added
dev dependencies: **0**; added unique package name/version pairs, peers,
optional-platform packages and lock entries: **0**. No new candidate package
licenses or tarball/unpacked bytes are introduced. Existing shared dev tools and
the preinstalled Effect package are foundation dependencies, not Candidate A's
runtime closure. `workflow.ts` imports only shared metrics/policy at runtime and
imports no Effect. Actual loaded-module/import/RSS measurements remain unavailable
pending benchmark authorization and independent boundary review. No production
bundle exists. The original foundation's known `minimatch@11.0.9` low advisory is
not remediated by this scoped candidate; no unrelated audit fix was attempted.

## Conditions, telemetry and limitations

Initial elapsed time supplied by the maintainer: **5 minutes 29 seconds**. This
supersedes the initial report's unavailable full-duration field as human-provided
elapsed evidence; it is not reconstructed active time. The shared maintenance
interruption is excluded from active candidate implementation time.

Resumption's first tool time checkpoint: `2026-12-07 05:42:45 UTC` (00:42:45
America/New_York). The delivery PR records its final delivery checkpoint and
observed resumption wall interval. Active reasoning/tool execution time, wait-time
breakdown and exact platform session duration are unavailable; tool checkpoints
are not proof of continuous activity. The initial elapsed interval and resumed
wall interval are reported separately, not summed into invented active time.

The available session identity is Codex based on GPT-6. Exact model build, reasoning
effort and actual implementation input/cached-input/output token counts remain
unavailable. Tools were local shell/patch operations, clock and the GitHub connector
for issue/delivery metadata; no subagents were used. The shared correction and
additional context are a fairness limitation, not a fresh independent trial.
Node **24.22.1**, npm **11.19.1**, TypeScript **6.0.3**, macOS (`darwin`) **x64**
were observed. The foundation correction used Node 24.22.3; this patch difference
must be controlled before comparative measurements. CPU/power mode and quiet-machine
conditions have not been established for benchmarking.

Synthetic fixture usage remains separate: the success case aggregates **40 input /
8 cached input / 12 output** over four attempts; one transient specification retry
is **50 / 10 / 15** over five; one revision is **70 / 14 / 21** over seven. Cached
input is included in input. Missing fields retain null totals plus known subtotals
and missing counts. These are synthetic workflow metrics, not implementation-agent
telemetry or costs. No monetary cost is inferred from Codex subscription usage.

Benchmark commands, output schemas and measurement boundaries are proposed in
`README.md`; the benchmark test is deliberately disabled in normal validation.
No comparative benchmark, import/RSS sample, score, winner or adoption ADR was
executed or produced. Runtime/overhead evidence remains unavailable until the
separate authorized measurement/review step.

All candidate inspection/modification stayed in this checkout. No other candidate
worktree, branch, commit, implementation, session or artifact was inspected.
The supplied permission profile permits broader reads, so sibling-read enforcement
was not independently established; no outside-checkout probe was attempted.
Worktrees/instructions are not sandboxes. Cooperative synthetic cancellation does
not prove containment of noncooperative Promises, OS processes, credentials,
network, resource quotas, persistence or distributed execution. No real agent/model
or Codex subprocess ran through the experiment. Git staging/commit requires access to this existing worktree's index/object metadata
stored outside the checkout; the sandbox initially rejected `git add` with
`index.lock: Operation not permitted`, then the scoped metadata escalation succeeded.
No source outside the checkout was inspected or modified. Git push/PR actions are delivery
operations authorized by the assignment, not experimental workflow capabilities.
No merge, Issue #11 closure or repository-settings change is authorized or performed.

## Final common behavioral case results

This table records the frozen scenario names and actual common-suite JSON reporter
results in registration order, all confirmed by the final complete check. Vitest
abbreviates some generated test titles, so names below come from the unchanged
scenario table. All 61 cases and all 16 mandatory IDs were exercised. Private
cases do not increase the count of mandatory scenario IDs.

| Case                                                                                  | Actual result |
| ------------------------------------------------------------------------------------- | ------------- |
| #1 successful end-to-end workflow                                                     | passed        |
| #2 transient failure then retry                                                       | passed        |
| #3 retry exhaustion                                                                   | passed        |
| #4 permanent failure without retry                                                    | passed        |
| #5 invalid structured response                                                        | passed        |
| #6 agent execution timeout                                                            | passed        |
| #7 cancellation before execution                                                      | passed        |
| #8 cancellation during execution                                                      | passed        |
| #9 review execution failure cancels sibling                                           | passed        |
| #10 cleanup after success                                                             | passed        |
| #11 cleanup after failure                                                             | passed        |
| #11 cleanup after timeout                                                             | passed        |
| #11 cleanup after cancellation                                                        | passed        |
| #12 failed gate then successful revision                                              | passed        |
| #13 revision limit escalates                                                          | passed        |
| #14 known event and token metrics                                                     | passed        |
| #14 unavailable token metrics remain unavailable                                      | passed        |
| #15 cleanup failure after success                                                     | passed        |
| #15 cleanup failure retains primary failure                                           | passed        |
| #16 unexpected agent exception is actionable                                          | passed        |
| #16 unexpected acquisition exception                                                  | passed        |
| #16 unexpected cleanup exception                                                      | passed        |
| #4 acquisition failure transfers no ownership                                         | passed        |
| #12 ordinary blocking findings trigger revision                                       | passed        |
| #1 minor findings permit human review                                                 | passed        |
| #15 cleanup has independent bounded deadline                                          | passed        |
| #6 overall deadline bounds revision work                                              | passed        |
| #4 permanent failure cannot opt into retry                                            | passed        |
| #4 transient code alone does not authorize retry                                      | passed        |
| #7 invalid input fails before acquisition                                             | passed        |
| #8 cancellation during backoff never starts retry                                     | passed        |
| #6 response at exact operation deadline times out                                     | passed        |
| #8 same-checkpoint human cancellation precedes timeout                                | passed        |
| #11 later cancellation does not overwrite latched failure or cancel cleanup           | passed        |
| #2 review retries while sibling remains useful                                        | passed        |
| #5 invalid reviewer response cancels sibling                                          | passed        |
| #4 quality gate execution failure is terminal                                         | passed        |
| #2 acquisition transient failure then exact retry                                     | passed        |
| #3 acquisition retry exhaustion                                                       | passed        |
| #6 acquisition timeout at fifty milliseconds                                          | passed        |
| #6 acquisition at exact deadline cannot progress and cleans any transferred ownership | passed        |
| #1 acquisition one millisecond before deadline succeeds                               | passed        |
| #8 cancellation during acquisition transfers no ownership                             | passed        |
| #8 cancellation during acquisition backoff prevents retry                             | passed        |
| #2 gate transient failure then exact retry                                            | passed        |
| #3 gate retry exhaustion                                                              | passed        |
| #6 gate timeout at fifty milliseconds                                                 | passed        |
| #6 gate response at exact deadline times out                                          | passed        |
| #1 gate one millisecond before deadline succeeds                                      | passed        |
| #8 cancellation during gate execution                                                 | passed        |
| #8 cancellation during gate backoff prevents retry                                    | passed        |
| #16 unexpected gate exception is actionable                                           | passed        |
| #12 gate retry counters reset independently for each revision                         | passed        |
| #6 builder operation deadline is enforced                                             | passed        |
| #6 code review timeout cancels its running sibling                                    | passed        |
| #6 QA operation deadline is enforced after its sibling completes                      | passed        |
| #3 review task exhaustion cancels its sibling after exact bounded retries             | passed        |
| #2 QA task can retry while code review remains useful                                 | passed        |
| #6 agent timeout uses the retried attempt deadline                                    | passed        |
| #6 acquisition timeout uses the retried attempt deadline                              | passed        |
| #6 gate timeout uses the retried attempt deadline                                     | passed        |

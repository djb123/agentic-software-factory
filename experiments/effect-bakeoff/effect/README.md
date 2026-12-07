# Candidate B — blocked on shared deterministic driver

Part of [Issue #11](https://github.com/djb123/agentic-software-factory/issues/11).
Assignment 2B, December 7, 2026. This is an **unfinished, unreviewed working copy**,
not a passing submission. Implementation stopped under the assignment's explicit
shared-defect rule. No shared file or assertion was changed. No comparative score,
technology selection, adoption ADR, merge or issue closure was performed.

## Preparation and boundaries

- Approved foundation and current HEAD:
  `5ac0b5b9d8faa75dd42220e202c882c0d62e831e`.
- Existing branch: `spike/11-candidate-b`; initial working tree was clean.
- Node `v24.22.1`, npm `11.19.1`, exact locked Effect `4.2.1`.
- Final candidate commit: **unavailable**; stopped before commit/push/draft PR.
- No other candidate worktree, branch, commit, implementation, session or results
  were inspected. No live model, subprocess or GitHub mutation was invoked by the
  synthetic workflow. Only Issue #11 was read through the GitHub connector.
- Configured filesystem permissions are not proof of containment. A verified
  denial test for sibling reads is unavailable: attempting those reads would
  violate this assignment. No out-of-checkout exploration was performed.

## Reproducible shared-driver blocker

From this working copy:

```sh
npm ci --cache .cache/npm
npm test -- experiments/effect-bakeoff/effect/workflow.test.ts
```

Actual result after local candidate corrections: **56 passed, 5 failed / 61**.
All 16 mandatory IDs execute, but mandatory acceptance has **not** passed.

| Exact shared case name                          |  ID | Observed result                                                                        |
| ----------------------------------------------- | --: | -------------------------------------------------------------------------------------- |
| failed gate then successful revision            |  12 | Revision 1 reviews time out at 100 ms; oracle expects two gate calls, observes one     |
| revision limit escalates                        |  13 | Same premature revision 1 timeout; oracle expects three gate calls, observes one       |
| ordinary blocking findings trigger revision     |  12 | Same premature revision 1 timeout; oracle expects two gate calls, observes one         |
| cancellation during gate execution              |   8 | Gate completes and workflow becomes ready at 49 ms before driver delivers cancellation |
| cancellation during gate backoff prevents retry |   8 | Gate retries at 10 ms and becomes ready; oracle expects one gate call, observes two    |

All remaining exact names in the unchanged [61-case table](../tests/scenarios.ts)
passed this run. IDs 8, 12 and 13 therefore remain failing; passing variants do not
compensate for them. The full suite is the reproduction, not an isolated oracle
fragment or a claimed substitute passing workflow.

The driver checks cancellation and opens ready review barriers at
[harness.ts:420–448](../tests/harness.ts#L420), then awaits another complete event
loop turn at line 449. That drain can start a new revision or a gate. Lines 450–457
advance to the next virtual timer without rechecking the new barriers or
cancellation conditions. This makes fixture coordination depend on which side of
that drain an operation becomes pending.

A temporary diagnostic wrapper logged the real candidate events and human abort
without changing shared code. It was removed after inspection. Observed trace:

- At time 0, revision 0 reviews validate and its negative gate completes. Revision
  1 builder validates; both revision 1 review attempts start and wait on their
  revision's barrier. Before another `openReady()`, the driver advances to 100.
  Both review attempts time out; only the revision 0 gate ever executes. The
  fixture has no requested service delay for those reviews.
- In the gate-execution cancellation case, the gate starts at 0, the driver jumps
  to 49, and the workflow completes cleanup and returns ready at 49. The human
  abort occurs only afterward, during harness failure cleanup. There was no human
  cancellation to propagate while the gate was active.
- In the gate-backoff case, the first gate fails transiently at 0 and schedules
  its 10 ms retry. The driver jumps to 10 before checking its new gate-failure
  record. The retry and successful cleanup finish before human abort is delivered.

These events explain the independent oracle failures without requiring native
Effect timer sleeps or an additional scheduler drain hook. All workflow sleeps
are already bridged into the shared clock. Candidate-side delays added solely to
wait for the harness would alter experimental execution conditions.

Requested foundation review: make driver coordination observe newly available
barriers and cancellation checkpoints before advancing virtual time, preserving
all existing assertions, deadlines and workloads. Reproduce against this actual
candidate and independently test the driver. Any corrected foundation must be
reviewed and applied consistently under the [handoff protocol](../handoff.md).
**No correction is implemented or presumed approved here.** Remaining candidate
bugs may exist; this blocker is not a complete correctness certification.

## Candidate decisions and remaining work

`workflow.ts` exports the framework-independent `RunWorkflow`. Internally it uses
stable APIs from installed `effect@4.2.1` source, matching the foundation's pinned
upstream verification. One Context service and `Layer.succeed` provide injected
services. Effect composition and typed primary outcomes implement stage flow;
`Effect.all` bounds the two reviewers and interrupts a failed task's sibling.
`Schedule.recurs` bounds retries, and all schedule/deadline sleeps use an explicit
Effect Clock adapter over the common monotonic clock. AbortSignal delivery is
bridged through callback interruption. Callback finalizers join the actual service
Promise so returned usage and late ownership remain observable before release.
A scoped finalizer owns cleanup, with a fresh signal and independent grace period;
cleanup failures become domain outcomes retaining the primary outcome.

This working copy still requires focused candidate race/integration tests,
maintainability review and complete acceptance validation after the shared blocker
is resolved. In particular, equal-time failure arbitration and noncooperative
external services are not certified. No OS containment, process termination,
production durability or real execution safety is claimed.

## Validation and correction history

1. Restricted `npm ci --cache .cache/npm` failed with registry `ENOTFOUND`.
   Auto-reviewed network execution installed 137 packages and audited 138, with
   one low severity advisory and the existing optional `fsevents` script warning.
   A subsequent cache-backed `npm ci` restored the installation after the initial
   restricted install finished. No global tool or dependency policy was changed.
2. First typecheck failed: an Effect helper omitted its service environment type.
   First common-suite run: **29 passed, 32 failed**. Most failures were retry
   events emitted while Effect evaluated the schedule before its retry predicate.
3. Corrected the helper's environment parameter and guarded retry-event emission.
   Typecheck passed; second common-suite run: **56 passed, 5 failed** as above.
4. Diagnostic tests were temporary and removed. Their extra abort observer caused
   an expected listener-count failure of its own; that diagnostic instrumentation
   is not part of the candidate or the reported 61-case result. Candidate files
   were formatted with the installed Prettier. No shared assertion was weakened.

Final full-check and measurement results are recorded below after execution.
These are pre-submission local corrections. No independent review, resubmission
or unplanned human implementation intervention occurred.

## Evidence availability and proposed measurements

Changed-file manifest (all candidate-private):

- `experiments/effect-bakeoff/effect/workflow.ts` — implementation.
- `experiments/effect-bakeoff/effect/workflow.test.ts` — common-suite registration.
- `experiments/effect-bakeoff/effect/README.md` — decisions, journal and blocker.

Shared contracts/policy/validators/fixtures/scenarios/oracle/methodology,
manifests/lockfile, root configuration, production source and existing tests are
unchanged relative to the approved foundation. No packages were introduced. Effect
was already installed in the foundation; its use still has import/runtime/disk
cost, with **79,001,483 unpacked bytes** recorded by the foundation. Additional
candidate dependency closure and lockfile entries: zero. No production bundle
measurement exists.

Exact model/version and reasoning setting: **unavailable** from reliable session
telemetry. The agent is identified as Codex based on GPT-6; this does not establish
a comparable exact model configuration. Approval policy: `auto_review`; sandbox:
workspace-write with restricted network. Actual implementation-agent input,
cached-input/output tokens, active duration, platform start/end telemetry and
monetary cost: **unavailable**. Commit timestamps are not substituted. Human
response gaps and equivalent settings for the other session are unavailable.

Synthetic success usage is independently asserted by the common case: 4 attempts,
input 40, cached input 8 (a subset of input), output 12, no unavailable fields.
These fixture numbers are **not actual implementation-agent telemetry**.

Benchmark execution is blocked until correctness and the foundation driver are
reviewed. Proposed commands, **not yet implemented or executed**:

```sh
npm test -- experiments/effect-bakeoff/effect/benchmark.test.ts
node experiments/effect-bakeoff/effect/import-benchmark.ts
```

A future private benchmark must use the real candidate and unchanged rig/driver:
10 warm-ups plus 100 sequential measurements in each of five fresh blocks, for
success, bounded retry and one revision separately. Measure immediately before
`RunWorkflow` through result settlement after cleanup; exclude rig construction
and assertions, include driver scheduling. Fresh-process import/RSS needs 20
samples plus an empty-module baseline with equal harness preload. Preserve raw
samples and report nearest-rank p95, median, range, mean and sample deviation.
Commands/boundaries require equivalence review before timing. Machine conditions,
runtime samples, import/RSS, tarball-byte measurement, independent findings and
comparative evaluation remain unavailable; no timing or score is inferred.

## Final blocked-working-copy checks and counts

- `npm run check`: **failed**, exit 1. Typecheck, lint (zero warnings) and
  formatting passed. Tests: **186 passed, 5 failed, 191 total across 11 files**;
  all five failures are the common cases listed above. The 130 pre-existing and
  foundation tests passed; the candidate registration contributed 56 passes and
  five failures. The check chain correctly stopped before its build step.
- Separate `npm run build`: **passed**.
- `git diff --check`: **passed**; untracked candidate source also checked with
  `git diff --no-index --check /dev/null PATH`.
- `npm ls --all --json`: **passed**, exit 0. Manifest and lockfile have no delta.
- Exact-final-head hosted Quality/CodeQL: **unavailable**, no new commit or PR.
- Focused candidate race tests and benchmarks: **not completed** after stop.

Working-copy nonblank physical line counts (comments/imports/braces included):
implementation **473**, registration/test source **3**, candidate documentation
**166**. Shared implementation **817** and shared test source **3,051**
are reported separately. These are not measurements of a final reviewed commit.
No candidate configuration, generated source or extra dependency is included.

Counting method: Python 3 standard library; select paths with
`git ls-files --cached --others --exclude-standard -- experiments/effect-bakeoff/effect experiments/effect-bakeoff/shared experiments/effect-bakeoff/tests`.
For each selected UTF-8 `.ts`, `.js` or `.md` file, use
`sum(bool(line.strip()) for line in Path(name).read_text().splitlines())`.
Files in `shared/` are shared implementation, files in `tests/` are shared test
source; in `effect/`, `.test.ts` is candidate test source and `.md` is documentation.
Include untracked candidate files explicitly because no candidate commit exists.
A final approved measurement must instead use the reviewed tracked-file manifest.

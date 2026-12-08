# Historical Candidate A blocker: common deterministic driver gap

This report describes the initial checkpoint `experiment-11-candidate-a-initial`.
The approved correction and authorized resumption supersede its stopped status;
see [EVIDENCE.md](EVIDENCE.md). Original results remain preserved below and in Git.

Part of #11, Assignment 2A. Observed December 6, 2026 (America/New_York).
Implementation is incomplete and uncommitted. This is a defect report for independent
foundation review, not a candidate delivery or comparative evaluation.

Foundation and current HEAD: `5ac0b5b9d8faa75dd42220e202c882c0d62e831e`.
Branch: `spike/11-candidate-a`. The initial working tree was clean.
Node `24.22.1`, npm `11.19.1`. No branch was created or changed.

## Reproduction

From this checkout after dependency installation:

```sh
npm test -- experiments/effect-bakeoff/conventional/workflow.test.ts
npm test -- experiments/effect-bakeoff/conventional/driver-reproduction.test.ts --silent=false --reporter=verbose
```

The first command runs every unchanged common behavioral case against the initial
real Candidate A implementation: **56 passed, 5 failed, 61 total**. The failing
case names are:

- #12 failed gate then successful revision
- #13 revision limit escalates
- #12 ordinary blocking findings trigger revision
- #8 cancellation during gate execution
- #8 cancellation during gate backoff prevents retry

The second command runs three diagnostic probes that expect the common assertion
to reject, then independently check the resulting timeline. These are diagnostic
successes, not additional passing workflow acceptance cases. The probes observe
events/results only and do not change the shared scenarios, clock, services,
barriers, cancellation or assertions.

| Common case                                     | Actual result                    | Reproduced timeline                                                                                                                             |
| ----------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| failed gate then successful revision            | timeout, code-review, revision 1 | Both revision 1 reviews start at 0 ms; the driver advances to their 100 ms deadline before opening that revision's barrier. Only one gate runs. |
| cancellation during gate execution              | ready                            | Gate starts at 0 ms, settles at 49 ms, cleanup and readiness complete. Human cancellation is never delivered before return.                     |
| cancellation during gate backoff prevents retry | ready                            | Gate attempt 1 fails at 0 ms; attempt 2 starts at 10 ms and succeeds. Human cancellation is never delivered before return.                      |

## Shared driver cause and required review

In `tests/harness.ts`, `exercise` checks cancellation at lines 420–447, opens
ready review barriers at line 448, then drains a full event-loop turn at line 449.
Opening a barrier lets the real workflow progress through gates and into a new
revision during that drain. At lines 455–457 the driver advances the virtual
clock without rechecking newly eligible barriers or cancellation conditions.

Consequently a newly ready revision barrier can stay closed until its operation
deadline, and newly started gates or gate backoff can complete before the driver
returns to its cancellation checks. Adding native scheduling delays or dummy
clock waits to the candidate to fit this driver would distort the unchanged
workload and measurement conditions.

Independent review should correct the common driver so it processes newly eligible
barriers and human interventions before advancing virtual time, with regressions
for immediate multi-revision execution and gates reached after barrier release.
The exact correction and consistent application to both candidates require the
frozen-foundation correction protocol in `../handoff.md`. No shared file was edited.
No other candidate work, branch, commit, session or results were inspected.

## Actual checks and incomplete work

- Initial `npm ci --cache .cache/npm` failed with registry DNS `ENOTFOUND` under
  restricted networking. The approved network-enabled retry passed: 137 packages
  installed, 138 audited; one low-severity advisory and the existing optional
  `fsevents` script-policy warning remain. No dependency or script-policy changes.
- An early `npm run typecheck` before installation completed failed because `tsc`
  was not installed. The post-install run found Candidate A's own TS2367 narrowing
  error in the final readiness check. This local error remains uncorrected because
  implementation stopped on the shared defect. It is separate from the driver gap.
- `npm run check` was invoked and fails at that same typecheck error. Subsequent
  lint, formatting, full repository tests and build have not run in this candidate.
- The initial common-suite run passed 56 cases and failed the five listed above.
  All 16 mandatory IDs were exercised; mandatory acceptance is not satisfied.
- `git diff --check` passed for the tracked diff, which is empty. All candidate
  additions are untracked; this does not establish formatting or full quality.
- No commit, push, draft PR, final candidate SHA or hosted Quality/CodeQL evidence
  exists. These remain pending the corrected foundation and completed candidate.

## Preserved local work and experimental conditions

Changed-file manifest, entirely within this candidate directory:

- `workflow.ts`: initial conventional orchestration implementation, incomplete.
- `workflow.test.ts`: unchanged-suite registration.
- `driver-reproduction.test.ts`: three diagnostic probes described above.
- `BLOCKER.md`: this report.

The initial implementation uses injected services and monotonic time, async/await,
AbortControllers, bounded attempt/revision loops, concurrent review tasks, a
first-outcome latch, service joining and independent exactly-once cleanup. It adds
no dependencies and imports no Effect. It has not received independent review;
focused terminal-race tests, benchmark proposal, full source/dependency accounting
and final implementation evidence remain pending. Do not treat it as validated.

No human implementation intervention occurred before this stop. The initial
assignment supplied approval and scope. No subagents, real models, Codex
subprocesses, external repositories or experimental GitHub mutations were used.
Issue #11 was read through the GitHub connector; delivery mutations were not begun.
Shared contracts, fixtures, policy, validators, oracle, dependencies, root config,
production code and existing tests are unchanged.

The session identifies the agent as Codex based on GPT-6; exact model build and
reasoning settings are unavailable. Actual input/cached-input/output implementation
token telemetry, active duration and complete session wall duration are unavailable.
No implementation costs are inferred. Tool-observed UTC time was
`2026-12-07 04:55:55` during preparation and `04:59:58` after diagnosis; these are
checkpoints, not full implementation duration. The synthetic ready case reports
40 input / 8 cached input / 12 output tokens over four agent attempts; these are
fixture usage, not actual implementation telemetry. No benchmark timings or scores
were collected.

Execution was scoped by instructions to this checkout, and all repository reads
and writes stayed here. The supplied permission profile permits broader reads;
sibling-read enforcement was not independently established. No outside-checkout
probe was attempted because the assignment forbids outside inspection. Worktree
isolation is not a security sandbox. Network escalation was limited to installing
locked npm dependencies. Global tooling and security policy were unchanged.

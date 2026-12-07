# Independent candidate assignment protocol

Do not start either candidate until independent foundation review and explicit
human approval. This document prepares later assignments; it authorizes no new
session or implementation in Assignment 1.

## Freeze and isolation

The maintainer records the full reviewed foundation commit SHA, PR/review links,
approval date and shared-file manifest. If merging creates a different SHA, choose
the exact approved merged foundation SHA and use it for **both** candidates.
Do not use a mutable branch name as the experimental baseline or let one candidate
start from the other's work. Candidate branches/worktrees should be created from
that same SHA, for example after setting `FOUNDATION_SHA` to the approved hash:

```sh
git worktree add -b spike/11-candidate-a .worktrees/11-a "$FOUNDATION_SHA"
git worktree add -b spike/11-candidate-b .worktrees/11-b "$FOUNDATION_SHA"
```

Worktrees are code isolation, **not security sandboxes**. Configure each session's
enforced filesystem/service permissions to its authorized checkout; do not permit
access to the sibling implementation or unrelated files. Preserve the existing
containment limitations and do not expand credentials, network or model execution
permissions. If tool enforcement cannot prevent sibling reads, explicitly record
that fairness limitation; instructions alone are not a verified boundary.

Use fresh separate implementation sessions, equivalent model/reasoning settings,
tools and approval policy where available, and the same assignment text below with
only the candidate-specific paragraph changed. Record actual settings and any
unavailable fields; do not assume unavailable settings are equivalent. Neither
session may inspect the other branch, diff, artifact, review or completed code.
The shared foundation is the complete initial implementation context.

## Equivalent assignment text

> Implement only your assigned candidate for approved Issue #11, beginning at the
> maintainer-recorded exact reviewed foundation SHA. Read repository instructions,
> the complete issue and every common experiment document. Preserve the frozen
> shared contracts, policy, validators, fixtures, scenarios, oracle and methodology.
> Implement `RunWorkflow` as `runWorkflow` in your candidate directory's
> `workflow.ts`; add its common-suite registration and focused private tests.
> Implement the complete specification → builder → concurrent code review/QA →
> deterministic gates → bounded revision or escalation workflow. Meet every
> shared terminal, identity, retry, deadline, cancellation, resource and usage rule.
> Use no real models, Codex subprocesses, GitHub mutations, external repositories,
> production imports, automatic approval or merge. Do not inspect the other
> candidate. Use Node 24/npm 11, run `npm ci`, `npm run check`, `git diff --check`,
> and report every scenario's actual result, private tests, local and exact-head
> hosted validation, first-submission failures, corrections/interventions, source
> manifest, dependencies, settings and available actual implementation metrics.
> Missing measurements remain unavailable; synthetic usage is reported separately.
> Document implementation decisions and known limits. Commit and deliver on the
> assigned candidate branch for independent review; do not score either technology
> or create an adoption ADR. Stop if shared requirements need correction.

Only candidate-specific paragraph A:

> Use conventional strict TypeScript: async/await, Promises, discriminated typed
> results, explicit dependency injection/concurrency, AbortController/AbortSignal,
> try/finally and bounded retry/revision/deadline coordination. Do not import
> Effect or add another orchestration framework. Favor idiomatic readable code.

Only candidate-specific paragraph B:

> Use the verified exact Effect 4.2.1 internally: stable v4 typed errors/composition,
> Context services/layers, structured concurrency/interruption, scoped resources,
> bounded retry schedules and timeouts where appropriate. Bridge the common clock
> and AbortSignal explicitly. Preserve framework-independent public contracts and
> represent cleanup errors as domain outcomes. Avoid unstable APIs, unnecessary
> layers and additional packages. Use version-matched documentation/pinned source.

## Collection and integration

Each builder records its baseline SHA, final candidate SHA, changed-file manifest,
check evidence and implementation conditions. Only candidate-directory files,
private tests/docs and a scoped journal entry are candidate deltas; shared files,
dependency versions and root quality policy must match the frozen baseline.
Inspect both diffs independently before integration, including any changed public
contracts, expected outcomes, ignored output or unauthorized service access.

After both are frozen, a separate comparative-review branch starts from the same
foundation. Collect candidate-specific paths/commits with attribution (using
cherry-pick or selected path application after reviewing the entire diff), resolve
journal-only conflicts without altering behavior, then run both unchanged suite
registrations together. Record source SHAs and the integration SHA; revalidate the
exact head in hosted CI. Neither candidate branch may absorb the other's work
before both implementations are submitted and frozen.

The independent reviewer checks gates, rubric evidence, code examples, measurements
and biases, then drafts the comparative report and **proposed** ADR in the separate
comparison assignment. The human makes the architecture decision and merge
approval. Foundation PR acceptance does not approve Effect for production.

## Corrections after freeze

No unilateral edits to common requirements, fixtures, tests or scoring. A necessary
correction requires explicit independent/human review, a documented defect and
corrected foundation commit, consistent application to both candidates and rerun
of both suites. Record whether either builder already saw the defect or gained
implementation knowledge, how context/interventions changed and whether restart
from the corrected baseline is needed for fairness. Preserve original results;
do not erase a failed first trial or rescore retrospectively with changed anchors.

Assignment 2F's [coordination correction record](foundation-correction.md) preserves
the reported 56/61 first trials, independent driver reproduction, changed-file
manifest and fairness limits. Its delivery PR records the corrected immutable head
and exact-head hosted validation. The correction remains proposed until independent
review and explicit human approval. Neither actual candidate was inspected or
rerun; both must use the same approved correction before comparative evaluation.

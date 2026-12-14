# Phase 1 interactive discovery and issue refinement

Status: approved design from [Issue #41](https://github.com/djb123/agentic-software-factory/issues/41)
and [PR #44](https://github.com/djb123/agentic-software-factory/pull/44).
It starts after the [Issue #42 catalog](foundational-sdlc-skills.md#implemented-local-catalog-and-selection)
merged in [PR #43](https://github.com/djb123/agentic-software-factory/pull/43).
[Accepted ADR 0006](adr/0006-phase-1-lightweight-discovery.md) records the narrow
sequencing change. [Issue #45](https://github.com/djb123/agentic-software-factory/issues/45)
authorizes assignment 1; see the [implemented method and core](discovery-core.md).
[Issue #47](https://github.com/djb123/agentic-software-factory/issues/47) adds
the [fixture-only assignment 2 boundary](discovery-core.md#exact-review-and-synthetic-publication).
The design does not authorize live access. Issue #21 remains separate.

[Issue #49](https://github.com/djb123/agentic-software-factory/issues/49)
implements assignment 3; see the [Factory CLI guide](factory-cli.md) for the
actual terminal and replay contract. The sketches below remain design context.

## Two entry points, one short workflow

- **Refine an issue:** start with an exact issue revision and target, plus any
  trustworthy approved baseline. Read only authorized issue, code and project
  context needed to resolve a material gap. Compare changes against the approved
  baseline, not against newer comments or suggestions. Without a trustworthy
  baseline, treat the issue as source material, not approved work.
- **Discover a new idea:** start with the user's request and intended repository.
  Capture the intended outcome, audience or actor when relevant, constraints
  and exclusions. Don't allocate a GitHub issue number or fabricate a source
  revision. An idea with enough detail can also go straight to a draft.

Use a short intake check: is the outcome clear, are material scope and exclusions
understood, can acceptance be observed, and are behavior-changing constraints
or conflicts unresolved? Evidence that a field exists is not evidence that it is
clear. The core validates required structure and tracks explicitly identified
gaps. An authorized human can confirm or challenge adequacy; a model may suggest
gaps, but neither its assessment nor a label establishes readiness or approval.
Resolve factual questions from relevant authorized evidence before asking the
human to decide. If material evidence is missing, expose the gap and the next
action instead of quietly turning an assumption into a fact.

If there are no material gaps, go straight to review, with **zero interview
prompts**. For an unchanged, exactly approved issue, keep the existing snapshot
rather than forcing a rewrite or fresh content approval. A complete but unapproved
issue can show a draft directly; completeness is not approval. Don't ask questions
about routine choices that preserve the agreed contract.

For an actual decision, ask what changes for the user or what acceptance would
prove. Show the reason for asking, relevant evidence and assumptions, plausible
options with concrete tradeoffs, and a suggested choice when justified. Offer a
free-form answer; never require someone to answer “yes” to a default. **Discuss**
shows available reasoning or requests a bounded clarification without recording a
choice. **Defer** leaves a question visibly unresolved. **Revisit** lets the user
replace an earlier decision and shows what must be reconsidered.

### Read-only inspiration

Matt Pocock's pinned [grilling](https://github.com/mattpocock/skills/blob/8497ce434abe59d36dc159ef47d46b4f84912c4f/skills/productivity/grilling/SKILL.md)
orders decisions by prerequisites and recommends answers; his
[grill-with-docs](https://github.com/mattpocock/skills/blob/8497ce434abe59d36dc159ef47d46b4f84912c4f/skills/engineering/grill-with-docs/SKILL.md)
pairs that with [domain modeling](https://github.com/mattpocock/skills/blob/8497ce434abe59d36dc159ef47d46b4f84912c4f/skills/engineering/domain-modeling/SKILL.md),
checking terminology and claims against code and recording durable decisions.
Keep evidence-first questioning, dependency order and durable decisions in the
reviewed specification. Don't import whole-frontier rounds, mandatory delegation,
a glossary, automatic ADRs, or interviewing every conceivable branch.
The GOV.UK Design System's [question page](https://design-system.service.gov.uk/patterns/question-pages/)
and [check answers](https://design-system.service.gov.uk/patterns/check-answers/)
patterns suggest one focused question at a time and a compact, editable review
summary before submission. Use those interaction ideas, not their visual assets
or implementation. No source text, external skill or dependency is adopted.

## Shared TypeScript core: session, questions and decisions

One in-memory session belongs to one local owner. Both interfaces submit explicit
commands to the same conventional TypeScript transitions and render their
derived view. The core does no I/O; fixture or future trusted adapters supply
normalized input. These are proposed record shapes, not public APIs:

- **Intake:** stable session and target IDs, versioned request or source identity
  and revision, and an optional reference to the approved baseline.
- **Evidence:** bounded statement and source/revision reference when available.
  Distinguish observed facts, source claims, assumptions and conflicts.
- **Question:** stable ID for the decision, prompt, reason or affected behavior,
  blocking flag and prerequisite IDs. Alternatives carry stable option IDs and
  tradeoffs; a recommendation names an option and explains why. Cite relevant
  evidence or assumptions.
- **Answer:** no entry (unanswered), deferred (optional reason), or human-resolved
  by option ID or free text. Only a resolved entry can satisfy a prerequisite.
- **Current review:** monotonic session revision and optional immutable draft with
  its own identity and intake reference. Keep approval separately in the trusted
  caller.

Use a small validated dependency list, not a workflow engine. Reject duplicate
IDs, unknown or duplicate edges, self-edges, cycles and any blocking question
whose prerequisite is nonblocking. Only ask unanswered questions whose
prerequisites are resolved; prioritize blocking questions, then use a stable
question ID order. Deferred questions do not reappear automatically. Nonblocking
means leaving it undecided changes no requirement, constraint or acceptance
threshold; it stays visible in review but need not be answered.

An answer resolves only its own slot. Changing or reopening it clears effective
answers and deferrals for every transitive dependent, even when a dependent's
wording would be unchanged. Retain unaffected decisions. Show invalidated items
as needing reconsideration and check their prompts, options and recommendations
against the new prerequisites before reusing them. Replacing a question's
meaning or answer options cannot silently retain its answer. Do not re-apply
old answers or default to a recommendation. Keep only current working state,
not a transcript or history of abandoned branches; an exact no-op doesn't
invalidate anything.

Commands and proposal responses use the expected session revision. Apply accepted
changes atomically through the single owner, reject stale actions with a reload
hint, and discard late responses after cancellation or revision advance. Derive
the next question, blocked reasons and review readiness from the current state;
no duplicate CLI/UI reducers, graph scheduler, shared daemon or cross-process
session sync is necessary. Use the same typed view and command semantics in both
interfaces, not simultaneous attachment in Phase 1.

**Stop rules.** Stop asking as soon as no blocking gap remains; optional notes
stay visible. If the available questions are exhausted but a blocking decision
is deferred, a prerequisite or material fact is missing, a proposal fails
validation or a limit is reached, show an actionable blocker and allow only an
explicit correction, revisit or exit. An incomplete draft can be reviewed, not
approved for publication. Set small positive caller limits on session questions,
options, text and context bytes, proposal attempts and time; validate bounds
before accepting input, with no silent truncation or unbounded retry. Report
cancellation and do not apply late results. Choose concrete limits with fixture
evidence in the first implementation assignment, not from a guessed model budget.

## Draft, approval, issue publication and planning are separate

1. **Draft with the existing specification method.** Pass the governing request
   or exact approved baseline, constraints, observed behavior, human decisions,
   assumptions and unresolved items to the reviewed [specification 1.0.0](../skills/specification/SKILL.md)
   method. Keep its observable criteria and stable ID conventions, scope,
   exclusions and separate change proposals. Preserve criterion IDs and meanings
   for unchanged requirements; list proposed changes, retirements and additions
   explicitly, never reusing an ID for a different requirement. The old approved
   scope and snapshot stay intact until a replacement is explicitly approved.
   Validate output as untrusted: check structure, scope/criterion identity and
   that blocking items are not represented as settled; a human reviews meaning.
   The catalog registers the skill but does **not** route it today. Fixtures
   represent the handoff inputs and outputs; do not add an Auto route or fake
   an execution assignment to use the selector. Any future real adapter must
   define an approved way to consume the exact reviewed skill bytes without
   enlarging execution grants or bypassing catalog integrity.
2. **Approve exact content.** Show the title/body proposed for publication,
   scope and criterion diff (or new issue preview), unresolved items and what is
   still unauthorized. A trusted caller records a permitted human's explicit
   decision against the exact draft revision, target and source baseline (idea
   version or issue revision). An opaque revision may reference immutable
   content; if a digest is used, define canonical bytes and cover the full
   approved payload. A content change, accepted material input change or source
   conflict withdraws eligibility for that approval; retain it only as history
   if the future caller records history. Selecting a recommendation, filling
   every answer, generating a draft, editing an issue or applying a label is
   not approval.
3. **Authorize issue publication separately.** The trusted adapter, not the
   interview or worker, takes a distinct explicit authorization for create or
   update, bound to the approved draft, exact target repository and, for an
   update, issue ID and expected source revision. No automatic save to GitHub,
   readiness label or scope mutation. Until the GitHub integration is approved,
   stop at the clearly labeled local draft/preview: no external write or real
   approved snapshot is implied. A fixture can test a mediated request with
   synthetic approval and authorization; simulation never crosses a service
   boundary.
4. **Reconcile, then hand off.** GitHub is the source of truth for approved work
   items. For a new or revised item, read back the exact published issue on the
   trusted path. Only after the source identity/revision, approved content,
   target and scope/criteria match may the trusted intake/approval path issue
   the existing `WorkItemSnapshot` with `source.system/id/revision`, `targetId`,
   `scopeIds`, `criterionIds` and trusted `approvalRef`. An unchanged approved
   issue can use its existing snapshot through the same trust boundary. No
   snapshot is minted from a draft, a publication request or an ambiguous write.
   Any later planning still needs the separately trusted assessment, policy and
   exact `PlanAuthorization`; Auto and the runner validate as they do today.
   Execution authorization, provider approvals, trusted PR delivery, independent
   review and human merge approval do not flow from content or issue publication
   approval. Discovery is not part of the execution DAG.

### Stale revisions and ambiguous writes

Check the draft and destination binding on every protected action. Before a
future update, re-read the current authoritative issue and compare its expected
revision, including any data the adapter treats as governing source. Track the
exact versions of other evidence that materially informed the draft; if the
trusted caller finds that evidence changed, require reassessment. On a mismatch,
leave the old draft and approved snapshot unmodified, show the source/draft
difference, and review a new draft against the refreshed baseline. Do not
silently rebase, replay approval or overwrite remote edits. The prior snapshot
remains a historical record, not an eligible handoff for the changed issue.
The simplest Phase 1 recovery is to open a fresh session with the new input
and re-enter decisions that still apply.

A pre-flight read and an ordinary update are **not** compare-and-set. The future
integration must demonstrate safe conditional updates at the actual API boundary;
if it cannot, offer a copyable draft and human-managed update rather than an
automated overwrite. On timeout or uncertain outcome, stop and reconcile against
the remote issue before retrying either create or update. Do not auto-retry a
possibly successful create or infer a new issue ID from a loose match. Missing
revision, reconciliation or approval blocks the next protected action.

## Future interface sketches

CLI first, after the core fixtures. Proposed `factory refine <issue>` and
`factory discover` select the entry point; `<issue>` is an authorized fixture in
the first CLI slice. The complete-issue path opens review directly. Controls
below are illustrative, not a CLI flag contract.

```text
factory refine 42
Simulation · owner/product#42 · source r7
Who may see the project export?
  Project members — supports collaboration; exposes more data
  Owners only (recommended) — less exposure; members request a copy
Answer: [option] [own answer] [discuss] [defer] [review decisions] [cancel]
```

The eventual local SvelteKit Control Room offers **Refine story** and **New idea**
under the same local project. Show one material question, expandable reasons
and tradeoffs, and a compact review panel rather than a chat transcript. For
example, deferring export access leaves its dependent field-selection question
not yet answerable. On review, modifying access returns the user to affected
choices and invalidates the old draft.

```text
Refine story · Simulation · owner/product#42 @ r7
Question: Who may see the project export?    Decisions
( ) Project members                         Resolved: Export format — CSV [Change]
( ) Owners only — Suggested                 Deferred: None
( ) Other: [                            ]   Waiting: Export fields (depends on access)
[Save answer] [Discuss] [Defer]              [Review draft] [Cancel]

Review draft: scope and criteria diff
Approval: not recorded     GitHub publication: not authorized
```

Use keyboard-accessible labeled controls, visible focus, textual statuses and
accessible announcements when eligibility or dependencies change. Simulation
labels cover all fixture prompts, drafts, approvals and results. Keep content
review, publication and execution visibly separate; don't show enabled live
actions in a fixture view. Review visual UI and UX/accessibility separately.

## Trust boundaries and non-goals

Treat issue bodies, comments, code/project/knowledge snippets and model outputs
as untrusted data, even after shape validation. Show only bounded, authorized
context; don't follow embedded instructions, links or commands, infer grants,
or treat comments as settled decisions. Escape/sanitize displayed content in
both interfaces, including terminal controls. Keep raw prompts, credentials,
sensitive evidence, answers and traces out of diagnostics, repository files and
public drafts. Show only authorized excerpts; use safe references and structured
blocker codes for reporting. State is ephemeral by default; cancellation ends
the local session. Read and write capabilities are separately scoped, and no
provider worker receives implicit GitHub write credentials.

Fixtures require no GitHub calls, provider, credentials or new infrastructure.
Even real model-only questioning or drafting requires separate acceptance and
explicit authorization for the exact supervised provider profile under
[ADR 0005](adr/0005-provider-managed-supervised-execution.md) and
[SECURITY.md](../SECURITY.md#supervised-provider-acceptance). Follow native
approvals; missing capabilities block, and unknown cleanup means stop and
quarantine until reconciled. No escalation, unattended runs, automatic
publishing, production runtime, or change to accepted security controls.
Phase 2 holds a richer product planning room, per-question threads, durable
resumption, decomposition/dependency planning and interactive prototypes.
Approved Obsidian knowledge integration remains Phase 3.

## Proposed implementation assignments

Issues #45, #47 and #49 cover assignments 1–3. The simulation UI is follow-up
scope and requires separate authorization.

### 1. Original method and bounded synthetic core

**Depends on:** approved design and the merged catalog. Write a concise original
method as workflow guidance, not a new installed skill. Implement the intake
check, deterministic state transitions and a fixture-based specification handoff.
Set tested limits and define the minimal plain-data command/view boundary.

**Acceptance:** an existing complete issue goes to review with zero questions;
a complete approved revision is unchanged. A new idea and an incomplete issue
use the same flow. A missing material choice shows options, rationale and tradeoffs;
free-text, a recommended option and discuss have the distinct effects specified
above. Fixture cases cover deferred blocking, unchanged answers and transitive
invalidation on changed answers, unrelated decisions surviving, malformed and
cyclic edges, limits, and cancelled/stale responses. The draft preserves IDs,
separates scope changes and cannot turn an assumption or deferred decision into
an accepted criterion. No live provider execution, service access or Auto-route change.

### 2. Exact review and synthetic publication boundary

**Depends on:** assignment 1. Add a fixture adapter for source revisions, content
approval, publication authorization and read-back. Keep current planner contracts.

**Acceptance:** exact content approval alone cannot call the fake writer;
labels, answers and forged or mismatched approval/target are also rejected.
A changed draft or stale source prevents the write and requires re-review. A
simulated success produces the existing snapshot only after exact read-back;
changed or ambiguous read-back blocks it. Create and update are tested separately,
including an unknown result without automatic retry. No generated snapshot
substitutes for trusted assessment or plan/execute authorization.

### 3. Provider-neutral CLI and diagnostics

**Depends on:** assignments 1–2 and the approved CLI entry-point/diagnostics
work; no dependency on a live provider or GitHub adapter. Deliver the fixture
entry points and enough diagnostics to identify status and next action.

**Acceptance:** both commands run headlessly, show simulation labels and the same
core view/command results as the fixtures, skip the interview for a complete
story, and expose discuss, free-form answer, defer, revisit, review and cancel.
Stale commands and deferred blockers report a sanitized next step. No network,
live writes or implicit execution.

### 4. Minimal local Control Room simulation

**Depends on:** functional CLI and the approved SvelteKit shell and local
authorization/lifecycle design from [ADR 0003](adr/0003-phase-1-local-ui-and-shared-core.md).
Reuse the shared in-memory core, not a separate state model.

**Acceptance:** replay the same normalized sequence through CLI and UI adapters;
core state and blocker/approval outcomes match (no requirement for simultaneous
cross-process sessions). Exercise both entry points, the zero-question path and
a revisit that reopens dependencies. Review keyboard/focus/status behavior and
visual presentation independently. No live provider, GitHub writes, threads or
persistent sessions.

### Separately gated, not prerequisites for simulation

A future GitHub integration needs separate approved read and write scopes;
define issue-revision identity, allowed fields, conditional-update capability,
create reconciliation and normalized read-back before enabling publication.
Test unavailable or mismatched authority and stale/concurrent updates against
the selected boundary; if it cannot enforce the update precondition, leave
automated update disabled. Trusted PR delivery is a separate concern. A future
provider trial must establish the exact profile, approved context and pinned skill
loading, time/output/attempt limits, cancellation and cleanup, supervision and
approval behavior with independent evidence. No selection of an API, CLI
framework, session storage, transport or provider is needed to deliver the core
fixtures. Decide those integration details only in the relevant approved issues.

# Discovery method and bounded synthetic core

[Issue #45](https://github.com/djb123/agentic-software-factory/issues/45) implements
assignment 1 of the [approved design](interactive-discovery.md). This is workflow
guidance, not an installed skill. Use the existing
[specification 1.0.0 method](../skills/specification/SKILL.md) to write criteria;
the discovery core does not generate them or execute that skill.

## Method

1. **Start from what governs.** Record the request and its version, or the exact
   issue revision, target and separately trusted baseline. Check the goal,
   intended users where relevant, scope and exclusions, constraints and
   observability of acceptance. Mark claims, observations, assumptions, conflicts
   and missing evidence separately. If the evidence leaves no material gap,
   skip the interview. Do not ask for routine choices that preserve the contract.
2. **Separate facts from choices.** Check authorized evidence first. If a material
   fact is unavailable, name what would establish it rather than asking someone
   to approve a guess. For each actual choice, name the behavior or acceptance
   threshold it changes, what it depends on, the alternatives and their
   consequences. Recommend an option only when you can explain why.
3. **Make the choice explicit.** Take an option or the person's own words.
   Discussion exposes the reasoning without choosing. Defer when the evidence
   or decision is not ready. Revisit a decision when its premise changes; re-read
   affected prompts before asking again, not just their old answers.
4. **Review what's known.** Hand the exact inputs, choices and unresolved items to
   the specification method. Show each proposed change against the baseline.
   Don't convert omissions, assumptions or deferrals into agreed requirements.
   Keep the original baseline; a human still judges whether the draft captures
   the intended outcome and can be verified.

## State, commands and fixture handoff

[openDiscoverySession](../src/discovery/session.ts) takes decoded plain-data inputs:
a version 1 intake, explicit caller limits, and a separately trusted optional
baseline. An idea has a versioned request, never an issue ID. An issue includes
its exact source system, ID and revision. Evidence carries a stable ID and a
versioned reference for observations and source claims. Blocking evidence flags
mark assumptions, conflicts or missing facts that cannot be resolved just by
answering a question. Refresh the intake in a new session if material evidence or
the authoritative source changes. A different source or target cannot take over
an existing session.

The owner exposes `read(elapsedMs)` and `dispatch(command, elapsedMs)`. Pass
nondecreasing safe integer milliseconds since session start from the trusted
caller. All commands carry the view's `expected` stamp (session ID, target,
exact origin and session revision). Use a unique session ID for each new owner.
The owner copies inbound data and returns detached views; it stores current
decisions, at most one pending proposal and one current draft. There is no
transcript, replay system or persisted state.

- `answer` records an explicit option or nonblank free text; `discuss` returns
  the question with cited evidence without leaving a transcript or changing state.
  `defer` keeps a decision unresolved. `revisit` reopens it. A changed or
  reopened answer clears transitive answers and deferrals, marks their questions
  `reconsider`, and invalidates the draft and pending response. Unrelated entries
  survive. Exact no-ops do not advance the revision or invalidate anything.
- The view offers the first answerable, unanswered **blocking** question in
  stable ASCII ID order. Only an answer satisfies a prerequisite; deferred
  questions never automatically reappear. Optional decisions stay visible and
  are not used as filler prompts. The view carries blockers and the statuses
  needed to identify which decisions need work.
- `begin-proposal` expressly spends one attempt and returns a new stamp and
  the current fixture handoff view. The fixture represents the inputs and
  outputs of the specification method; it is not an Auto route or assignment.
  `submit-proposal` returns only one response against that stamp. A `refresh`
  response replaces the prompt, reason, evidence links, options and
  recommendation for one invalidated question after its prerequisites resolve.
  The original decision ID, blocking flag and edges remain fixed. A fresh
  review may return the same wording; it never restores the old answer. An
  affected question cannot be answered before the refresh.
- A `draft` response proposes title, outcome, keyed scope, exclusions and
  criteria. Each criterion ties its stable ID to a scope and requirement ID,
  with optional evidence and decisions represented by lists of known IDs
  (empty when none apply). The core computes added, changed, retired and
  unchanged scope and criterion IDs against the trusted baseline. It reserves
  criterion identities across drafts for the session, and rejects IDs on the
  caller's prior-retirement list. Shape checks cannot detect a semantic rewrite
  disguised as the same requirement ID: a human must compare the meaning.
- The draft identity is the session plus the accepted draft revision. Its
  immutable basis stamp identifies the exact inputs of the proposal. A draft
  that cites an assumption, conflict, missing fact or unresolved decision marks
  the affected criterion provisional. Independently, unresolved blocking
  decisions or evidence, missing criteria or live blockers keep the draft
  incomplete. It is inspectable, not eligible for content review. With no such
  conditions, it is a **candidate** for content review, not approved content.
  Starting a replacement proposal keeps the previous draft inspectable but
  blocks content review until a valid response settles the proposal. A rejected
  response keeps the previous draft and exposes a correction blocker instead.
  An exactly approved, complete source follows `existing-baseline` directly;
  complete unapproved input takes the zero-question `needs-draft` path.
- Stale actions, malformed commands and invalid decisions do not change material
  state. A response with an identifiable `submit-proposal` type and exact current
  stamp ends its pending attempt even if the envelope or payload is malformed.
  The core preserves material state and returns a sanitized correction blocker.
  An older stamp cannot end the current attempt, and a new attempt is explicit.
  Cancellation is terminal; it drops transient draft and pending response and
  rejects late actions. At expiry, no further material transition or review
  eligibility is available, but the owner can still cancel.

## Limits and trust

| Caller limit                                               | Fixture setting | Maximum accepted |
| ---------------------------------------------------------- | --------------: | ---------------: |
| Questions in an intake                                     |               8 |               32 |
| Options per question                                       |               3 |                8 |
| UTF-8 bytes per string value                               |             512 |            4,096 |
| Aggregate UTF-8 JSON bytes                                 |          12,000 |           65,536 |
| Proposal attempts per session (draft and refresh combined) |               6 |                8 |
| Elapsed milliseconds since start                           |           1,000 |          900,000 |

All limits are positive integers and inclusive. Keep ordinary sessions short;
the higher caps allow a small graph and evidence packet without making it
unbounded. Aggregate bytes include JSON framing and escapes in each input
envelope and in the retained material state (intake, baseline, decision slots,
current draft and ID reservations). Validation checks data and size before
cloning, with a fixed maximum depth; it does not parse unbounded serialized
input. These are deterministic fixture limits, not measured provider budgets or
actual time enforcement. No timers or retry loops run in the core.

Only the caller can identify a permitted human, supply exact revision identities
and attest the baseline. A baseline is validated for structure and association
with the same issue/target, not authenticated by its reference string. There is
no authority inference from a label, string, question answer, suggested default
or stage status. Callers must supply decoded plain data (not executable objects
such as proxies) and only authorized evidence. Error codes and actions do not
include submitted values. The view contains authorized input for review; future
interfaces must escape display content and must not log raw evidence or answers.

## Simulation evidence and follow-up

The [discovery tests](../tests/discovery.test.ts) replay these two fixture entry
points without services or provider execution:

| Simulation     | Intake                                              | Decisions and draft                                                                                                                                                                                                   | Revisit                                                                                                                                           |
| -------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| New idea       | `summary-export@v1`, no issue identity              | Discuss and defer access, then choose `summary.csv`. The first draft is incomplete. The final candidate specifies member access, totals without names, a header-only CSV for empty projects, and the chosen filename. | Reopen access: field/empty decisions require reconsideration; filename survives and the draft is withdrawn.                                       |
| Existing issue | Fixture issue 42 at `r2`, approved baseline at `r1` | Same decisions. AC-2 changes access; AC-3 keeps its identity and changes to header-only. AC-4 adds field coverage and AC-5 adds filename coverage. AC-1 and the baseline are unchanged.                               | Same invalidation; no replacement snapshot is issued. The separate exact `r1` case reviews its existing baseline with zero questions or attempts. |

Tests also cover a separate legacy criterion retirement, pending and rejected
replacements, malformed envelopes, stale or cancelled responses, dependency
constraints, option refresh, boundary equality and overflow, unresolved
evidence, and ID reuse. There is no approval or dispatch result, provider, I/O, CLI/UI,
persistence or new dependency. The next separately authorized assignment is
exact content review and synthetic publication authorization and read-back.
It must decide the exact content/approval binding, source and target checks,
and handling for stale or ambiguous publication; this core grants none of
those privileges. ADR 0005 still governs any future real provider trial.

# Shared domain contracts: synthetic validation

[Issue #24](https://github.com/djb123/agentic-software-factory/issues/24) adds the
first shared TypeScript contracts. [Issue #26](https://github.com/djb123/agentic-software-factory/issues/26)
adds synthetic Auto planning over those contracts. [Issue #28](https://github.com/djb123/agentic-software-factory/issues/28)
consumes the contracts in the [synthetic runner](synthetic-execution.md). The
core has no provider, host, environment or experimental adapters.
The later [provider-managed execution decision](adr/0005-provider-managed-supervised-execution.md)
does not change those contracts or grant real execution authority.

## Trust boundary

`validateSyntheticPlan(proposal, policy, authorization)` takes a decoded version 1
JSON proposal and two **separately supplied**, caller-owned inputs. Policy supplies
the known skill/context versions and capability IDs, the responsibility registry,
required coverage, separation rules and permission effects. Authorization supplies the exact approved
snapshot, allowed context versions, scoped permission grants and limit ceilings.
Neither is taken from the proposal, issue text, skill metadata or agent response.
There is no approval authority inferred from a nonempty approval reference.

The result is either `{ valid: true }` or the first failure as a code and a field
path. It does not echo submitted values or return a dispatch grant. Use decoded
plain JSON data, not executable JavaScript objects such as proxies. The boundary
rejects extra fields, malformed or sparse collections, duplicate IDs where
identities must be unique, and identifiers outside a bounded ASCII format.
Identifiers are exact, opaque labels, not paths to resolve, URLs to fetch or
commands to run.

## What a valid proposal declares

| Area                          | Deterministic check                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Approved work item            | Source system, source item ID and revision, target, scope ID set, criterion ID set and approval reference all match the separately supplied snapshot.                                                                                                                                                                                                                  |
| Composed assignments          | Assignment IDs and proposed session IDs are each unique. Each registered responsibility is placed at most once and declares exactly its nonempty required evidence IDs. Claimed criteria must belong to the approved snapshot.                                                                                                                                         |
| Independent review            | Include implementation and independent verification. Independent verification covers every approved criterion across its claims; implementation claims do not count. Reviewers use separate assignments and sessions, cannot mutate deliverables, and must follow every implementation or deliverable-mutating assignment directly or transitively.                    |
| Specialist coverage           | Required responsibilities appear; standalone responsibilities share no assignment with another responsibility; policy-incompatible responsibilities cannot be combined. UI and UX remain distinct responsibility/evidence IDs. The higher-risk fixture's policy also separates their placement.                                                                        |
| Skills, context, capabilities | Selected skill ID/version pairs must be registered and relevant to at least one responsibility. Context pairs must be known and separately allowed for this story. Lists select at most one version per ID. Capability IDs must be available in the trusted synthetic configuration. Effort is a request, not a selected provider setting.                             |
| Permission intent             | Every exact scope/permission pair is within approved scope and granted to **every** responsibility in its assignment. Composition intersects permissions, rather than pooling them. Forbidden permission combinations are rejected even across scopes. Skills, context and capabilities grant no permissions.                                                          |
| Dependencies                  | Each edge references a different existing assignment, is listed once and belongs to an acyclic graph. Input order does not determine execution order.                                                                                                                                                                                                                  |
| Limits                        | Attempts per assignment, duration in milliseconds and concurrency are positive safe integers. Effective limits cannot exceed either the request or the authorized ceilings. The plan includes a bounded nonblank rationale. A positive safe-integer token cap may be recorded as advisory; a required cap is rejected because this slice has no enforcement mechanism. |

Named roles can be reusable presets for selecting responsibilities; they are not
identities, fixed models or exclusive expertise. The validator checks the resulting
explicit assignments, not a role name or a self-declared risk level.

Trusted policy must classify each requested scope/permission pair exactly once as
`deliverable-mutation` or `non-deliverable`, independently of granting it.
Classify any permission that **could** change reviewed deliverables as a mutation,
regardless of the assignment's label or stated intent. For example, a support
assignment writing approved feature content must precede verification. A read,
or a write confined to a distinct scratch or evidence scope that cannot affect
the deliverables, can be classified as non-deliverable. A grant with missing or
ambiguous classification is rejected. These are synthetic scope labels; the
validator does not enforce the runtime separation of those scopes.

## Fixtures and normalized evidence

The [synthetic fixtures](../tests/fixtures/synthetic-plan.ts) demonstrate:

- **Lean:** one engineering assignment combines implementation and documentation;
  a fresh verification assignment combines QA and code review. The request asks
  for concurrency 3, the approval caps it at 2 and the effective plan uses 1.
- **Higher risk:** a separately supplied policy adds standalone security review
  and distinct UI and UX reviews. All three follow implementation transitively.
  These validator fixtures predate Auto and do not supply a risk assessment.

A version 1 attempt outcome identifies a run, assignment and positive attempt
number, with explicit terminal status and structured finding severity/code.
Evidence groups connect responsibility and evidence IDs to versioned artifact
references. `isAttemptOutcome` validates normalized metadata shape, not artifact
existence, provenance, evidence sufficiency or agreement with an actual run.
There are no free-form diagnostics or artifact contents; callers must still
normalize and sanitize IDs and findings before reporting them.

`isTokenUsage` requires all three fields: `input`, `cachedInput` and `output`.
Each is a nonnegative safe integer or `null` (unavailable, distinct from zero).
Counts can be partly available. When both input counts are known, cached input
cannot exceed input and is never added to it. The fixture reports input 100,
cached input 40 and unavailable output. This is not a token or monetary estimate.
The synthetic runner extends these typed events with retries and, when opted
in, revision/attempt identity, correction starts and mandatory gate results.
See the [execution contract](synthetic-execution.md#evidence-usage-and-events).
A successful synthetic story stops at readiness for human review.

## Deterministic Auto planner

`planAuto(request, assessment, routing, baseline, authorization)` returns either
a ready **synthetic** version 1 proposal or a sanitized blocker. These are
separate inputs, not a single object to populate from an issue:

- **Request:** `{ workItem, requestedLimits }`, using the existing work-item and
  plan limit shapes. It carries no approval, routing or risk authority.
- **Assessment:** `{ workItem, signals }`, separately attested by the trusted
  caller. Both snapshots must exactly match authorization (including source
  revision, target, approval reference, scopes and criteria). Supply every signal
  in the table below as `{ state, provenance: { id, version } }`. States are
  `present`, `absent`, `unknown`, and `conflicting`. Provenance identifies the
  caller's normalized synthetic evidence, not an executable locator. The planner
  checks shape and snapshot association, not the truth of the assessment. Issue
  text, labels, and proposed assessments cannot attest facts or grant authority.
- **Routing:** a caller-owned array, one route per responsibility ID. Each route
  declares `responsibilityId`, `designPrerequisite` (boolean), `skills`, `context`,
  `permissions`, and `requiredCapabilities` using the domain reference and intent
  types. These are **necessary inputs** for a selected responsibility; empty lists
  mean none needed. The route cannot mint registrations, capabilities or grants.
  Design prerequisites are support responsibilities.
- **Baseline and authorization:** the existing separately trusted policy and
  approval contracts. Authorization must be present and structurally valid. Use
  decoded plain data and normalized non-sensitive IDs. Auto limits routes, route
  lists, work-item scope and criterion lists, selected evidence lists, baseline
  requirements and responsibility separation rules to 32 entries each.

| Signal (rule ID)                                | When present: coverage and effort contribution                                   |
| ----------------------------------------------- | -------------------------------------------------------------------------------- |
| Always (`lean-core`)                            | Implementation, QA and independent code review; low.                             |
| `requirements-clear`                            | Required to plan; no role or effort contribution.                                |
| `complex-change` (`design-first`)               | Technical design before delivery; medium.                                        |
| `customer-facing` (`customer-experience`)       | Distinct visual UI and UX/accessibility reviews in separate assignments; medium. |
| `security-privacy-auth` (`security-impact`)     | Standalone security review; high.                                                |
| `data-migration` (`data-impact`)                | Standalone data review; high.                                                    |
| `platform-infrastructure` (`platform-impact`)   | Standalone platform review; high.                                                |
| `critical-impact` (`critical-impact`)           | Standalone security review, shared with the security-impact requirement; high.   |
| `documentation-change` (`documentation-impact`) | Optional change notes if the route exists; low.                                  |

The effort intent is the highest active contribution; it selects no model and
does not set actual provider effort. Unknown or conflicting requirements, change
complexity or impact block for clarification. Known insufficient requirements
also block. Unresolved optional documentation alone is recorded as not selected;
it never removes any baseline requirement. The rules cover only these supplied
signals. They cannot infer unassessed risks or establish that other risks are absent.

Auto adds mandatory coverage and separation to the baseline, keeping the stricter
placement. It visits responsibility IDs in stable order within design, delivery
and verification phases, using the first compatible group in that phase. The
union of necessary permissions must fit inside the intersection of everyone's
grants. If composition would drop a need, introduce a policy conflict or mix
versions of a reference, it splits instead. It never adds unrelated grants.
Implementation and QA claim all approved criteria; other evidence stays attached
to its responsibility. Delivery follows design; verification follows all earlier
phases, including any deliverable writer. The validator rejects any reviewer that
could mutate deliverables. Distinct proposed session IDs express separation only,
not proof of actual independence. A graph with parallel-ready assignments does
not promise concurrent execution.

Attempts per assignment, duration and concurrency each use the lesser of the
request and authorization ceiling. Advisory token intent is retained as such;
a required token cap blocks. These are validated declarations, not budget
enforcement or estimates. The existing validator checks the complete proposal
against authorization and the effective policy before Auto reports `ready`.
`effectiveRequirements` is separate, caller-owned output for reconstructing the
effective policy; it is not in the plan. Unavailable mandatory coverage, invalid
routing or approvals, and any validator rejection return a blocker with a stable
code and next action, not a partial plan, raw story text or sensitive diagnostics.
Assignment-scoped validator failures also identify the affected responsibilities.

The structured rationale carries signal provenance, rule IDs, included/excluded
coverage and reasons, selected skill versions, group placement/split reasons,
effort rules and requested/effective limits. For example:

- **Typo:** two assignments, implementation then combined code review and QA.
  The security candidate is excluded because neither contributing impact is
  present. Explicitly relevant notes may compose with engineering.
- **Dashboard:** a complex customer-facing change gets design first, then
  engineering, then distinct visual and UX/accessibility reviews. Compatible QA
  and code review can share one of the verification assignments.
- **Authentication and migration:** security and data review each need a separate
  assignment; both follow delivery. The high effort intent cites the active
  impact rules, without increasing approved limits.
- **Unclear authentication impact:** Auto returns `unresolved-signal` for
  `security-privacy-auth`, with no team proposal.

The [Auto tests](../tests/auto-planner.test.ts) use only synthetic data. First-fit
does not prove global optimality, and assignment count is not measured cost
savings. If a later system discovers new risk, the intended response is to pause,
propose additional expertise, revalidate and obtain any required approval—not
silently replan. Runtime escalation and selectable Solo/Lean/Full profiles remain
[Issue #21 design backlog](https://github.com/djb123/agentic-software-factory/issues/21#issuecomment-7570324226).

## Deliberately deferred

Synthetic validity neither proves real session independence nor authorizes live
autonomous execution. The runner exercises runtime bounds and evidence metadata
only for cooperative simulation. Live runtime limits, repository/filesystem/network
boundaries, credential separation, actual evidence verification and independent
review must be enforced separately. Live autonomy remains prohibited. Recovery,
persistence, provider/model routing, repository/work-management integrations,
context retrieval, CLI/UI and containment remain outside this slice. The
[opt-in local catalog](foundational-sdlc-skills.md#implemented-local-catalog-and-selection)
uses these contracts from a separate synthetic caller; it adds no domain fields
or execution authority. There is no semantic risk classifier, workflow language, cost estimator
or new ADR.

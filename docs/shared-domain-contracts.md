# Shared domain contracts: synthetic validation

[Issue #24](https://github.com/djb123/agentic-software-factory/issues/24) adds the
first shared TypeScript contracts. The core has no provider, host, environment or
experimental imports. It does not plan assignments or execute them.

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
  No risk classifier is implemented.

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
The only typed events illustrate story start, attempt start/finish and story
finish; the successful story stops at readiness for human review.

## Deliberately deferred

Synthetic validity neither proves real session independence nor authorizes live
autonomous execution. Runtime limits, repository/filesystem/network boundaries,
credential separation, actual evidence verification and independent review must
be enforced separately. Live autonomy remains prohibited. Scheduling, recovery,
persistence, provider/model routing, repository/work-management integrations,
context retrieval, CLI/UI, containment and a skill content library are outside
this issue. No workflow language, risk classifier, cost estimator or new ADR is
introduced.

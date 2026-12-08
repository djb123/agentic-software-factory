# 0004 — Conventional TypeScript for initial production orchestration

- Date: 2026-12-07
- Status: Accepted
- Approval: the human maintainer explicitly approved Option A in the
  "Final Architecture Decision — Issue #11" instruction after reviewing PR #16
  at `6d47903330907c0a4bd598ffc5227f4e5b97581e`. This records architecture approval;
  independent final review and human merge approval remain required.
- Issue: [#11](https://github.com/djb123/agentic-software-factory/issues/11)
- PR: [#16](https://github.com/djb123/agentic-software-factory/pull/16)
- Evidence: [comparative report](../../experiments/effect-bakeoff/reviewer/REPORT.md)
- Extends: [0002](0002-cli-first-local-first-direction.md) and
  [0003](0003-phase-1-local-ui-and-shared-core.md); neither is superseded.

## Context

The factory needs deterministic, inspectable orchestration with bounded retries,
concurrent reviewers, cancellation and explicit resource ownership. Issue #11
compares conventional TypeScript and Effect 4.2.1 under frozen independent public
contracts, policy, synthetic services and 61 shared behavioral cases.

Both frozen candidates passed the common suite after the independently corrected
shared driver. Independent supplementary review found R1 in B: unsolicited service
cancellation was falsely attributed to a human. The original failed comparison
`b40956dadea57e9eaf10c403308d7497bddbfa74` is retained. After independent confirmation
and explicit maintainer authorization, one minimal correction on the comparison
branch preserved existing precedence and classified unsolicited cancellation as
an actionable, sanitized, nonretryable role-specific `unexpected_exception`.
The unchanged supplementary suite now passes 20/20; the full check passes 331
tests with two intentionally skipped performance tests. Final-head hosted checks
are linked in PR #16. Original submissions and their branches remain preserved.

The human approved deferring runtime benchmarks, import timing and RSS measurement
in favor of correctness, suitability and maintainability. Overhead score and
incomplete weighted total remain unavailable. Actual implementation token usage is
unavailable; synthetic fixture usage is not implementation cost. The experiment
does not establish a performance winner or conclusive superior reliability.

## Options considered

- **A — Conventional TypeScript for the initial engine:** viable and familiar, with explicit
  AbortController, Promise joining, retry and cleanup coordination. A passed the
  independent supplementary review without R1. It avoids an Effect runtime import
  and its learning/integration cost.
- **B — Effect as the orchestration core direction:** provides a consistent
  vocabulary for typed composition, concurrency, schedules and scopes, but a
  general commitment exceeds what this small synthetic comparison establishes.
- **C — Selective Effect internally, conventional boundaries:** permits those
  mechanisms where they solve a concrete orchestration/resource problem while
  containing coupling and preserving implementation replacement.

## Accepted decision and rationale

Use **Option A: conventional TypeScript for the initial production orchestration
engine**. Both candidates pass all final behavioral tests. A scored higher in
several independent review categories, while B required an additional
post-submission correctness correction. This experiment demonstrated no net
engineering advantage that justifies Effect's integration and framework coupling
for the initial engine. Maintainer familiarity and readability favor conventional
TypeScript. This is a human architectural judgment from bounded evidence, not a
claim of universally superior correctness or measured runtime performance.

The earlier proposal recommended Option C, giving weight to the maintainer's
initial preference for selective internal Effect and the candidates' independent
public contracts. After reviewing the completed evidence, scores and correction
history, the maintainer changed that preference and explicitly selected A. The
[original proposed ADR](https://github.com/djb123/agentic-software-factory/blob/6d47903330907c0a4bd598ffc5227f4e5b97581e/docs/adr/0004-selective-effect-orchestration.md)
and original results remain in history; this acceptance does not rewrite them.

Apply these boundaries in a separately authorized implementation issue:

- Implement the initial engine using conventional TypeScript, explicit typed
  outcomes, injectable services and bounded lifecycle/concurrency coordination.
- Preserve framework-independent orchestration/domain contracts and provider
  boundaries. External adapters remain conventional TypeScript; callers and
  providers must not depend on an orchestration framework's types.
- Keep the implementation replaceable without changing those contracts. Avoid
  speculative abstractions or an anticipatory Effect integration layer.
- Keep ordinary business logic, configuration, policies, knowledge management,
  CLI and UI conventional by default. Leave the existing Codex adapter unchanged.
- Retain exact Effect 4.2.1 solely as an experimental development dependency to
  reproduce this experiment. Introduce no Effect imports into production code
  and do not promote it to production dependencies.

## Consequences

The initial engine avoids a new orchestration framework's learning and coupling
cost. Conventional code must still explicitly own cancellation, Promise joining,
retry bounds, deadline precedence and cleanup; choosing A does not waive those
requirements. Independent behavioral tests remain essential.

Effect remains an evaluated alternative for future selective use. Its typed
composition, structured concurrency, schedules and scopes could become valuable
as needs change, but the experiment also exposed services/layers learning costs,
Promise/signal/clock integration overhead and custom terminal arbitration duties.
R1 demonstrates that interruption alone does not guarantee domain classification.

Effect is currently pinned at 4.2.1 as an experimental development dependency.
The verified package has no consumer runtime/peer/optional transitive closure,
but its documented unpacked size is 79,001,483 bytes. Retain MIT and applicable
third-party notices in any future distribution. No import/RSS/runtime or production
bundle measurement supports an overhead claim. Any future runtime adoption needs
an explicit dependency decision and appropriate maintenance/security review.

The fixtures assume cooperative services and in-memory resources. Effect
interruption establishes neither OS process containment, distributed durability
nor security isolation. Existing execution limits, filesystem/network/credential
boundaries and independent process-containment requirements remain in force.

## Validation and follow-up

The report preserves original failures, independent shared-infrastructure recovery,
both frozen source manifests, source-count differences, local correction batches,
the additional R1 correction cycle and human intervention, and rubric limitations.
Common and supplementary assertions, shared contracts/policy, production source
and dependencies are unchanged. No benchmark was executed or result inferred.

Explicit human architecture approval is recorded above. Stop for independent
final review; this documentation update neither implements the engine nor
authorizes merging or closing Issue #11. Production implementation requires its
own approved issue. Retain boundary conformance, cancellation/timeout cause tests,
exactly-once owned cleanup and the implementation replacement seam.

Reconsider selective Effect if concrete evidence shows complex execution graphs,
recurring concurrency or cancellation defects, increasingly complicated resource
lifecycles, or excessive retry/recovery duplication. Those are triggers for a
focused evaluation against the conventional baseline, not automatic adoption.
A future decision must demonstrate a net engineering benefit, account for
integration/dependency costs and receive explicit human approval. This ADR selects
no future provider, persistence, knowledge or UI architecture.

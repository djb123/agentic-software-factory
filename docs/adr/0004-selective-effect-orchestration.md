# 0004 — Selective Effect for internal orchestration

- Date: 2026-12-07
- Status: Proposed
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

- **A — Conventional TypeScript throughout:** viable and familiar, with explicit
  AbortController, Promise joining, retry and cleanup coordination. A passed the
  independent supplementary review without R1. It avoids an Effect runtime import
  and its learning/integration cost.
- **B — Effect as the orchestration core direction:** provides a consistent
  vocabulary for typed composition, concurrency, schedules and scopes, but a
  general commitment exceeds what this small synthetic comparison establishes.
- **C — Selective Effect internally, conventional boundaries:** permits those
  mechanisms where they solve a concrete orchestration/resource problem while
  containing coupling and preserving implementation replacement.

## Proposed decision and rationale

Recommend **Option C**, consistent with the maintainer's stated preference and
supported by demonstrated compatibility with framework-independent contracts.
This is an architectural judgment about bounded internal use, not a declaration
that B outperformed A. A remains a defensible implementation alternative.

Apply these boundaries only after explicit human approval of this ADR and a
separately authorized implementation issue:

- Effect may be used internally where structured concurrency, interruption, retry
  schedules, timeouts, typed failure composition or scoped resource management
  provide tangible value. Explain that value at each adoption point.
- Public domain contracts remain framework-independent. Keep framework-specific
  types, services, layers and error channels behind the orchestration boundary.
- External provider adapters remain conventional TypeScript unless a separately
  justified need arises. Keep ordinary business logic, configuration, policies,
  knowledge management, CLI and UI conventional by default.
- Leave the existing Codex execution adapter unchanged. This evaluation authorizes
  no migration or production dependency promotion.
- Avoid unnecessary abstractions. Preserve injectable services, independent domain
  outcomes and the ability to replace the orchestration implementation without
  changing callers or providers.

## Consequences

Selective use can concentrate concurrency and resource-lifetime mechanisms in a
bounded internal implementation. The team must learn Effect services/layers,
scope/interruption semantics, typed failure composition, schedules and timing.
Promise adapters still require explicit joining, AbortSignal propagation, late
usage/ownership accounting and domain classification. Deterministic terminal
precedence needs custom arbitration; Effect interruption alone does not implement
the policy. R1 and the correction history are evidence of those costs.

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

Require independent review of the correction, comparison and proposal, followed by
explicit human architecture approval. A passing PR does not accept this ADR.
Record that decision before any production Effect adoption. Future approved
orchestration work must retain boundary conformance, cancellation/timeout cause
tests, exactly-once owned cleanup and the implementation replacement seam. This
proposal neither implements that engine nor selects future provider, persistence,
knowledge or UI architecture. Issue #11 remains open pending review and decision.

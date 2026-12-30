# Architecture decision records

Use an ADR for a significant architectural decision: a new dependency or service
boundary, an execution/security model, or a technology selected after evaluation.
Routine implementation details do not require an ADR. The initial technology
selections come from [Issue #1](https://github.com/djb123/agentic-software-factory/issues/1)
and are recorded in the [living architecture](../architecture.md).

## Records

- [0001 — Codex spike response validation](0001-codex-spike-validation.md) — Proposed;
  records the Issue #4 implementation rationale, not a production integration choice.
- [0002 — CLI-first, local-first factory direction](0002-cli-first-local-first-direction.md)
  — Accepted under the human-approved Issue #7 principles.
- [0003 — Phase 1 local UI and shared core](0003-phase-1-local-ui-and-shared-core.md)
  — Accepted under Issue #9; extends ADR 0002 with interface/event requirements and
  Phase 1 UI sequencing, preserving the earlier decision.
- [0004 — Conventional TypeScript for initial production orchestration](0004-conventional-typescript-orchestration.md)
  — Accepted by explicit human architecture approval under Issue #11; replaces
  the earlier selective Effect proposal. Final PR review and merge approval remain
  separate requirements.
- [0005 — Provider-managed supervised execution and deferred external containment](0005-provider-managed-supervised-execution.md)
  — Accepted under Issue #33; updates Phase 1 sequencing without enabling real execution or weakening unattended gates.
- [0006 — Lightweight issue refinement and discovery in Phase 1](0006-phase-1-lightweight-discovery.md)
  — Accepted by the maintainer on December 13, 2026 ([PR #44](https://github.com/djb123/agentic-software-factory/pull/44));
  acceptance recorded under Issue #45. Narrows the discovery brought forward without changing execution authority.
- [0007 — Phase 1 local Control Room boundary](0007-local-control-room-boundary.md)
  — Accepted by the maintainer on December 15, 2026 under Issue #54 after final
  independent architecture and security review. Specifies foreground launch,
  explicit browser pairing and fixture-only ownership; implementation remains
  separately gated.
- [0008 — Active-use renewal](0008-active-use-renewal.md)
  — Accepted on December 19, 2026 under Issue #64; partially supersedes ADR 0007
  for local simulation launcher idle admission only.
- [0009 — Desktop-first Control Room](0009-desktop-first-control-room.md)
  — Accepted in [#79](https://github.com/djb123/agentic-software-factory/issues/79). Revises interface priority and sequencing
  in ADRs 0002 and 0003 while retaining the accepted browser boundary.

## Conventions

- Name records `NNNN-short-kebab-case-title.md`, starting with `0001`.
- Use sequential numbers and link the approving issue and implementation PR.
- Status is `Proposed`, `Accepted`, `Rejected` or `Superseded`.
- A proposal is not authorization to install or implement a candidate technology.
  Mark a record accepted only after the required human decision is recorded.
- Explain context, considered options, rationale, consequences and validation.
- Preserve accepted history. Supersede it with a new linked ADR when a later
  decision changes direction; do not silently rewrite the original rationale.
- Keep the living architecture consistent with accepted decisions. Do not put
  credentials, private prompts or execution traces in records.

## Template

```markdown
# NNNN — Decision title

- Date: YYYY-MM-DD
- Status: Proposed
- Issue: link to the approved specification or evaluation
- PR: link when available
- Supersedes / superseded by: record link, if applicable

## Context

What concrete problem or constraint requires a decision?

## Options considered

What viable options were evaluated, with what evidence and tradeoffs?

## Decision and rationale

What was selected, why, and where was approval recorded?

## Consequences

What benefits, costs, security implications and limitations follow?

## Validation and follow-up

What actual results support this decision, and what remains to verify?
```

# 0006 — Lightweight issue refinement and discovery in Phase 1

- Date: 2026-12-13
- Status: Proposed
- Issue: [#41](https://github.com/djb123/agentic-software-factory/issues/41)
- Proposed amendment: [ADR 0003](0003-phase-1-local-ui-and-shared-core.md) and [ADR 0005](0005-provider-managed-supervised-execution.md) for interface scope and delivery sequencing only.

## Context

Issue #41 records the maintainer-approved roadmap direction to clarify new
ideas and existing issues before planning, without forcing complete stories
through an interview. ADR 0003 placed interactive specification workspaces in
Phase 2. ADR 0005 sequences foundational skills, CLI and simulation UI and
requires separate acceptance for real execution.

## Options considered

- Defer all interaction to Phase 2: preserves the old UI slice but leaves
  unclear Phase 1 stories without a shared refinement path.
- Build a full interview workspace now: supports longer discovery but introduces
  persistence, richer collaboration and coordination before testing the method.
- Bring forward only bounded intake and draft review, using the same core
  from CLI to local simulation UI: delivers a useful path without adding an
  execution workflow or long-lived session infrastructure.

## Proposed decision and rationale

Choose the third option. After the catalog, define and test the bounded
[discovery design](../interactive-discovery.md) with fixtures, then surface it
via the functional CLI before the local SvelteKit simulation UI. Reuse the
specification skill for criterion writing. Complete stories go directly to
review. Discovery is upstream of the existing approved-work-item boundary;
separate exact content approval, publication authorization and planning or
execution authorization remain mandatory.

## Consequences

CLI-first, local-first, developer-owned authentication, conventional TypeScript,
trusted caller contracts and provider-managed supervised execution are
unchanged. The richer planning room, threads, durable resumption, decomposition
and interactive prototypes remain Phase 2. Obsidian remains Phase 3. No real
worker, live GitHub integration, new dependency or technology choice is
authorized.

## Validation and follow-up

The design documents fixture cases and small separately approved assignments.
Documentation review and repository checks do not prove the proposed runtime
or integrations. This proposed amendment records no new accepted ADR;
independent review and an explicit human decision must precede acceptance.

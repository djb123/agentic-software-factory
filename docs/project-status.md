# Agentic Software Factory project status

## Working on main

As of [PR #71](https://github.com/djb123/agentic-software-factory/pull/71),
the [CLI](factory-cli.md) runs local simulations with deterministic orchestration,
the [Discovery core](discovery-core.md) and foundational skills. UI and UX have
separate review skills. Live provider execution and GitHub delivery remain
outside the simulation.

The [Control Room](../README.md#local-control-room) uses SvelteKit, Svelte 5
and Simar UI CSS. It supports terminal pairing, local readiness checks and
accessible session warnings.

## Next priorities

1. [#69 — Activity-based session renewal](https://github.com/djb123/agentic-software-factory/issues/69).
   [ADR 0008](adr/0008-active-use-renewal.md) approves meaningful activity and
   **Stay connected** for local simulation only. Implementation is pending.
   The one-hour cap and revocation still apply.
2. [#65 — Interactive visual Discovery](https://github.com/djb123/agentic-software-factory/issues/65).
   The visual prototype shows responsive illustrated choices, decision navigation and
   a live specification. The design uses brick, dark steel, amber lighting and
   turquoise instruments. The maintainer holds `Factory-Discovery-65.zip`
   locally. These interactions are still planned for the Control Room.
3. [#21 — Proportional execution profiles and agent effectiveness](https://github.com/djb123/agentic-software-factory/issues/21).

## Starting a session

These priorities do not authorize implementation. Read the approved issue for
scope and acceptance criteria. Follow
[AGENTS.md](../AGENTS.md). Use a sibling worktree and a draft PR. Preserve
independent review and human merge approval.

## Keeping this page current

Update this page in the same PR when capabilities, decision status or priority
order change. Replace stale statements and remove completed priorities. Aim for
under 300 words. Keep history in the [engineering journal](engineering-journal.md)
and rationale in [ADRs](adr/README.md).

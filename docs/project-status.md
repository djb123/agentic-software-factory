# Agentic Software Factory project status

## Working on main

The [CLI](factory-cli.md) runs local simulations with deterministic orchestration,
the [Discovery core](discovery-core.md) and foundational skills. UI and UX have
separate review skills. Live provider execution and GitHub delivery remain
outside the simulation.

The [Control Room](../README.md#local-control-room) uses SvelteKit, Svelte 5
and Simar UI CSS. It supports terminal pairing, local readiness checks and
accessible session warnings. Under [ADR 0008](adr/0008-active-use-renewal.md),
meaningful activity and **Stay connected** can reset ten-minute idle access
in local simulation. Revocation, the original hour cap and the independent
five-minute sample limit remain unchanged. Reassess before live integrations.

## Next priorities

1. [#65 — Interactive visual Discovery](https://github.com/djb123/agentic-software-factory/issues/65).
   The visual prototype shows responsive illustrated choices, decision navigation and
   a live specification. The design uses brick, dark steel, amber lighting and
   turquoise instruments. The maintainer holds `Factory-Discovery-65.zip`
   locally. These interactions are still planned for the Control Room.
2. [#21 — Proportional execution profiles and agent effectiveness](https://github.com/djb123/agentic-software-factory/issues/21).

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

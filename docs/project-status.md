# Agentic Software Factory project status

## Current capabilities

The [CLI](factory-cli.md) runs local simulations with deterministic orchestration,
the [Discovery core](discovery-core.md) and foundational skills. UI and UX have
separate review skills. Live provider execution and GitHub delivery remain
outside the simulation.

[ADR 0009](adr/0009-desktop-first-control-room.md) makes desktop the primary
local experience. The [packaged app](desktop-validation.md) supports offline
sample Discovery through exact review. Desktop samples survive idle time
in memory and use bounded replay protection across cancellation.

The paired browser [Control Room](../README.md#local-control-room) uses SvelteKit, Svelte 5
and Simar UI CSS. It supports terminal pairing, local readiness checks and
accessible session warnings. Under [ADR 0008](adr/0008-active-use-renewal.md),
meaningful activity and **Stay connected** can reset ten-minute idle access
in local simulation. Revocation, the original hour cap and the independent
five-minute sample limit remain unchanged. Reassess before live integrations.

[Interactive Discovery](control-room-slice-2.md) supports local sample ideas
and issues through exact review, not approval or publication. The prototype
is not shipped. Broader session instrumentation is tracked separately in
[#75](https://github.com/djb123/agentic-software-factory/issues/75).

## Next priorities

1. Finish [desktop validation](desktop-validation.md) on the remaining
   platforms and verify physical sleep, activation and accessibility before
   claiming broader support. Keep browser research #75 deferred.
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

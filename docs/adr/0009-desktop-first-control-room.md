# 0009 — Desktop-first Control Room

- Date: 2026-12-29
- Status: Accepted by the maintainer in [#79](https://github.com/djb123/agentic-software-factory/issues/79)
- Issue: [#77](https://github.com/djb123/agentic-software-factory/issues/77)
- PR: [#78](https://github.com/djb123/agentic-software-factory/pull/78)
- Partially supersedes [0002](0002-cli-first-local-first-direction.md)
  and [0003](0003-phase-1-local-ui-and-shared-core.md) on interface priority and sequencing.

## Context and options

The [#76 workflow](../control-room-slice-2.md) reaches exact review today.
Opening it requires a terminal, a browser and proof copied between them.
For daily personal use the maintainer selected Electron so the operator can
launch from the OS and finish Discovery in one window on macOS, Windows or Linux.

Keeping the paired browser primary would minimize packaging work but retain that
handoff. Wrapping the existing HTTP launcher would reuse its server, yet still
require listener management and secure client authorization. Automatically
passing a pairing secret would change the accepted browser trust model.

## Decision and rationale

Use a packaged local renderer and a main-process owner connected by narrow
IPC. Reuse Svelte views and the existing controller. Replace
ADR 0002's CLI-first experience and ADR 0003's requirement to deliver a CLI
workflow first and follow with a minimal CLI-launched UI. Plan daily workflows
around desktop Discovery from the outset. Keep the CLI independently usable
for automation and headless work. The Phase 2 interaction roadmap gains no
additional scope from this proposal.

Keep execution local, factory infrastructure independent of product repositories,
repository access explicit and Codex and GitHub authentication developer-owned.
All interfaces share deterministic TypeScript policy, configuration, validation,
orchestration and typed results. Existing execution gates, independent review
and human merge authority stand. Browser ADRs [0007](0007-local-control-room-boundary.md)
and [0008](0008-active-use-renewal.md) remain in force.

For desktop simulation only, main selects untimed samples in both the
owner and shared controller. Keep work in memory across idle time and sleep.
Replace the desktop receipt quota with bounded history and a per-document
command sequence so eviction cannot enable duplicate execution. This allows
long reviews and repeated samples, but leaves work accessible indefinitely
in an unlocked window. Warn before voluntary loss. Browser and CLI defaults,
rate limits, validation and proposal budgets remain unchanged.

## Consequences

Bundling Chromium and Node provides a consistent rendering target and removes
the need for a separately installed runtime at launch. It increases download
size, memory costs and the number of platform builds. A privileged main process
makes a bridge mistake consequential. Budget for Electron security updates,
dependency and license review, rebuilding and retesting every supported target,
and eventually signing and secure delivery. Supporting two visual shells adds
regression work even while they share views.

## Validation and follow-up

The [migration plan](../desktop-control-room.md) defines the accepted trust
boundary, work-loss policy, fallback and first acceptance tests. Issue #79 authorizes only the local foundation.
Track [packaged validation](../desktop-validation.md) separately from design
acceptance. Require independent review and human merge approval.

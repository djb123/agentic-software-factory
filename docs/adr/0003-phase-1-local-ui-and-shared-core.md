# 0003 — Phase 1 local UI and shared core

- Date: 2026-12-04
- Status: Accepted
- Issue: [#9](https://github.com/djb123/agentic-software-factory/issues/9), explicitly
  approved by the human maintainer
- PR: [#10](https://github.com/djb123/agentic-software-factory/pull/10)
- Extends: [0002 — CLI-first, local-first direction](0002-cli-first-local-first-direction.md)

## Context

ADR 0002 establishes CLI-first, local-first, developer-owned authentication,
product independence and deterministic shared TypeScript policy. The previous
roadmap deferred the monitoring dashboard to Phase 3. Issue #9 approves a minimal
local UI in Phase 1, following a functional CLI workflow, and interactive skill
workspaces beginning in Phase 2. This record preserves ADR 0002's original rationale
and traces the revised delivery sequence without implying runtime implementation.

## Options considered

- Retain the Phase 3 dashboard timing: delays a local setup/progress interface and
  risks postponing interface contracts until after orchestration is established.
- Lead with the UI: adds a local server and interaction surface before proving
  the core workflow; conflicts with the approved CLI-first approach.
- Deliver the CLI first, then a minimal Phase 1 UI over the same core: establishes
  the functional workflow while making interface boundaries explicit early.

These are specification-level tradeoffs. No UI, framework scaffold or runtime
experiment was built to select this direction.

## Decision and rationale

Choose the third option, as explicitly approved in Issue #9. The proposed
`factory ui` command will launch a local SvelteKit application using Svelte 5.
The factory must remain fully usable without it. Both interfaces consume the same
shared TypeScript core; engineering policy, configuration, validation and
orchestration must not be duplicated in interface code.

The Phase 1 UI includes shell/navigation, setup wizard, runtime/dependency/auth
readiness, project/repository configuration, basic execution progress and stage
status, available input/cached input/output token metrics, quality gates, errors,
blockers and PR links. Define typed execution events and clear core/interface/
service boundaries during core development to avoid a later orchestration rewrite.
The [living architecture](../architecture.md#shared-core-and-typed-execution-events)
describes future contract requirements; the experimental JSONL stream is not the
completed shared-core API.

Phase 2 extends monitoring with potential specification interviews, requirements
clarification, architecture discussions, review resolution, human approval and
risk acceptance, blocker resolution and controlled resumption. All decisions
remain subject to deterministic policy, authorization and explicit state changes.

## Consequences

Future implementation specifications must address local server lifecycle,
authorization, sensitive data and duplicate-execution prevention across interfaces.
UI and UX review remain distinct. Localhost, instructions, worktrees and protected
branches do not provide complete agent containment or separate humans and agents
sharing credentials. Independent review and explicit human merge approval remain
mandatory, with enforceable execution boundaries required before autonomy.

The [four-phase roadmap](../architecture.md#phased-delivery) now separates the
minimal UI from advanced Phase 3 visualization, knowledge, analytics and
multi-project monitoring. Skills are reusable engineering methods, evaluated
selectively against a baseline before adoption under the
[engineering standards](../engineering-standards.md#agent-skill-evaluation).

This decision does not select a CLI framework, Codex CLI versus SDK, production
execution architecture, event transport or persistence. Effect remains an
undecided candidate pending a separate approved conventional-TypeScript-versus-
Effect technical experiment. No dependencies, external skills or runtime
functionality are introduced by Issue #9.

## Validation and follow-up

Issue #9 aligns the README, architecture, standards and roadmap; its implementation
PR records quality gates, individual acceptance evidence and final-head hosted CI.
Documentation checks validate consistency, not the future UI, orchestration,
authentication or security design. Approved implementation issues must validate
those behaviors and boundaries before adoption.

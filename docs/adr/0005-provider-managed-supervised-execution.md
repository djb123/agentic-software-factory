# 0005 — Provider-managed supervised execution and deferred external containment

- Date: 2026-12-12
- Status: Accepted
- Approval: the maintainer explicitly accepted the direction in Issue #33; implementation and merge require separate approval.
- Issue: [#33](https://github.com/djb123/agentic-software-factory/issues/33)
- PR: [#34](https://github.com/djb123/agentic-software-factory/pull/34)
- Amends: [ADR 0003](0003-phase-1-local-ui-and-shared-core.md) Phase 1 delivery scope and sequencing; the CLI-first sequence and shared core remain binding.
- Extends: [ADR 0002](0002-cli-first-local-first-direction.md) and [ADR 0004](0004-conventional-typescript-orchestration.md); local-first, developer-owned authentication, human merge governance, conventional TypeScript and execution-boundary requirements remain binding.

## Context

The synthetic core can validate plans and simulate bounded assignments and
revisions. The separate Codex spike allowed an unwanted sibling read; an owned
detached child survived process-group cleanup in the native containment
experiment. Neither certifies supervised execution. The [Issue #22 research](../isolated-execution-feasibility.md)
proposed an external containment trial; the subsequent [Issue #32 preflight](../isolated-execution-feasibility.md#issue-32-preflight-outcome)
did not establish an eligible profile or run any acceptance case.

## Options considered

- **Require external VM/container containment for Phase 1.** This could provide
  stronger independent boundaries if verified, but commits the project to VM
  lifecycle, network, storage and cleanup infrastructure before delivering the
  engineering workflow. The evaluated candidates did not clear preflight.
- **Build an execution harness and sandbox in the factory.** This duplicates an
  agent loop and security mechanisms the providers already maintain, creates
  an additional security boundary to maintain, and is not the factory's purpose.
- **Use established provider-native harnesses under supervision.** This keeps
  Phase 1 focused on software delivery while requiring evidence for the actual
  provider, settings and assignments. If the harness cannot enforce required
  capabilities, the assignment is blocked rather than run with weaker controls.

## Decision and rationale

Choose supervised provider-native execution as the Phase 1 direction: Codex
first after acceptance, Claude and other harnesses as separately evaluated
candidates. The factory owns approved requirements, deterministic planning and
orchestration, least-privilege assignment intent, authorized context, worktree
coordination, budget accounting/enforcement within demonstrated capabilities,
normalized evidence and observability, quality gates, revisions, and human
review and merge governance. Delegate execution, commands, filesystem/tool
sandboxing, network restrictions, authentication and native approvals to the
selected harness wherever supported. Keep provider details outside the shared
core behind small capability-oriented interfaces. Do not rebuild the agent loop
or sandbox. Worktrees isolate code, not trust.

Keep three modes distinct. **Synthetic simulation** is available today and
does not execute real workers. **Supervised execution** is proposed for explicitly
approved assignments only, with a human present and able to stop work and required
provider permission approvals retained. **Unattended execution** remains
prohibited until independently demonstrated containment and explicit human
approval. A missing or unknown mandatory capability blocks the run; no weaker
sandbox, silent approval bypass, automatic escalation, or unattended continuation.
Provider documentation, direct CLI use, CI and human supervision are not evidence
of containment. Workers get no arbitrary GitHub privileges; publication and
merges require separate human authorization.

## Consequences

This replaces the proposed external-containment-first sequencing in the
[Issue #17 synthesis](../architecture-synthesis.md) and withdraws the Phase B
provisioning proposal from [Issue #32](https://github.com/djb123/agentic-software-factory/issues/32).
Earlier research and its mandatory acceptance cases remain available for a future,
separately approved evaluation if deployment needs warrant stronger isolation.
No mandatory Docker, Colima, Lima, QEMU, custom hypervisor, virtualization fork,
or automatic runtime installation via npm. Choose the environment for the
assignment's capabilities and risk; text-only planning does not inherently need
a VM.

## Validation and follow-up

The next Phase 1 work is foundational SDLC skills, provider-neutral CLI and
diagnostics, then the minimal UI against simulation. Before any new real
execution, a separate issue must approve the [supervised provider acceptance
milestone](../../SECURITY.md#supervised-provider-acceptance), document observer
evidence and obtain independent review and explicit human risk acceptance.
Unknown cleanup blocks further assignments and publication. Trusted GitHub
delivery remains separately gated. This ADR authorizes no implementation,
live experiment, provider support claim or change to unattended acceptance gates.

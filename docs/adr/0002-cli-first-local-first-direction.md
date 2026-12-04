# 0002 — CLI-first, local-first factory direction

- Date: 2026-12-03
- Status: Accepted
- Issue: [#7](https://github.com/djb123/agentic-software-factory/issues/7)
- PR: [#8](https://github.com/djb123/agentic-software-factory/pull/8)

## Context

The foundation and bounded Codex spike do not yet provide a usable factory.
Issue #7 explicitly approves the product's architectural principles so future
issues can build toward a consistent developer experience without prematurely
choosing an orchestration runtime or agent integration.

## Options considered

- CLI-first local execution: fits a developer's existing checkout and accounts,
  makes actions inspectable and avoids a hosted credential service.
- Dashboard-first delivery: offers visibility but adds an interface and service
  surface before the engineering workflow has been established.
- A factory embedded in each product repository: simplifies initial proximity but
  couples reusable engineering policy to individual products.

These are direction-level tradeoffs, not benchmarked production designs. No CLI
framework, SDK, Effect implementation or hosting experiment was performed here.

## Decision and rationale

The human-approved requirements in Issue #7 and the maintainer's implementation
instructions authorize the following principles:

1. Deliver the developer experience through a **CLI first** and execute **locally
   first**, using explicitly authorized product repositories.
2. Use **bring-your-own Codex and GitHub authentication**. Developers retain their
   own accounts; the factory must not introduce a shared credential store by default.
3. Keep factory infrastructure **independent of product repositories**.
4. Place engineering policy in a **shared TypeScript core** supporting a future
   CLI and dashboard, with interface code separate from service integrations.
5. Use **deterministic engineering orchestration** for state transitions, quality
   gates, bounded revisions and escalation; delegate bounded tasks to agents.
6. Require independent review and preserve **human authority over merges**.
7. Define, enforce and test **explicit security boundaries** for filesystems,
   processes, credentials and network/service access before autonomous execution.

These principles reduce duplication and keep delivery evidence and accountability
visible. Local-first execution is not offline execution: Codex and GitHub require
service access, with future data-sharing policy defined in approved issues.

## Consequences

Future interfaces should reuse policy rather than implement competing workflows.
Authentication adapters must use least privilege and keep secrets out of product
repositories, logs and committed artifacts. Product access requires explicit
authorization; neither a checkout nor a worktree grants service or filesystem scope.

The existing spike remains experimental. This ADR does **not** select Effect,
Codex CLI versus SDK, a CLI framework, deployment topology, sandbox technology or
production execution architecture. It does not implement a Factory CLI, shared
core packaging, GitHub integration or dashboard.

## Validation and follow-up

Documentation and the README diagram reflect these approved principles. The
spike's allowed sibling read is evidence that local execution and worktrees do
not establish read isolation. Future approved issues must validate containment,
authentication handling and orchestration behavior before production adoption.
Issue #7's PR records actual quality gates; they verify the existing foundation,
not the unimplemented architecture.

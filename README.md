# Agentic Software Factory

[![Quality checks](https://github.com/djb123/agentic-software-factory/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/djb123/agentic-software-factory/actions/workflows/ci.yml)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

A CLI-first, local-first engineering platform in development: turn approved GitHub
Issues into tested, independently reviewed pull requests using OpenAI Codex and
deterministic TypeScript orchestration. Humans retain merge authority.

**Status: experimental foundation.** The complete issue-to-PR workflow and Factory
CLI are not implemented. Today the repository provides a strict TypeScript
toolchain and a bounded, read-only Codex execution experiment. Public release is
subject to a separate maintainer decision; repository visibility remains private.

## Why this project

Engineering automation needs more than generated code. It needs clear requirements,
bounded execution, evidence from quality gates, independent review and a person
accountable for delivery. This project explores those practices as reusable
infrastructure for developers and small teams working across product repositories.

It is also an engineering portfolio: the [journal](docs/engineering-journal.md)
records experiments, failures, review findings and improvements, while
[architecture decisions](docs/adr/README.md) explain the reasoning behind the work.

## What works today

| Implemented                                                                                                                       | Evidence                                                                                            |
| --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Node.js 24 LTS, npm 11, strict TypeScript and reproducible installation                                                           | [Engineering standards](docs/engineering-standards.md)                                              |
| Type checking, linting, formatting, deterministic tests and compilation in CI                                                     | [Quality workflow](.github/workflows/ci.yml)                                                        |
| Experimental Codex CLI adapter with incremental JSONL parsing, independent schema validation, time/output bounds and cancellation | [Spike report](docs/codex-execution-spike.md)                                                       |
| Synthetic-fixture demo and simulated process tests requiring no live model calls for normal checks                                | [Source](src/codex/) and [tests](tests/)                                                            |
| Documented review process, security limitations and architectural direction                                                       | [Security policy](SECURITY.md) and [accepted ADR](docs/adr/0002-cli-first-local-first-direction.md) |

**Planned:** issue intake, production orchestration, specialized engineering agents,
enforced execution boundaries, managed worktrees, bounded revisions, cost metrics,
persistent knowledge and a dashboard. Roadmap entries do not authorize implementation.

## Architecture direction

The diagram shows the **intended architecture**, not an available end-to-end flow.
Only the TypeScript foundation, quality gates and experimental CLI adapter exist.

```mermaid
flowchart LR
    Developer[Developer] --> CLI[Future Factory CLI]
    Dashboard[Future dashboard] --> Core[Shared TypeScript core]
    CLI --> Core
    Core --> Policy[Deterministic engineering policy]
    Policy --> GitHub[GitHub Issues and pull requests]
    Policy --> Boundary[Required execution security boundary]
    Boundary --> Agents[Future bounded Codex tasks]
    CodexAuth[Developer-owned Codex authentication] --> Agents
    GitHubAuth[Developer-owned GitHub authentication] --> GitHub
    GitHub --> Gates[Automated checks and independent review]
    Gates --> Human[Human merge approval]
```

The factory will run locally and remain independent of product repositories.
Developers will bring their own Codex and GitHub authentication. A shared
TypeScript core will support the CLI first and a future dashboard; it will separate
engineering policy from interfaces and service adapters. The internal Codex CLI
versus SDK choice, CLI framework, Effect evaluation and production execution
architecture remain open. See the [living architecture](docs/architecture.md).

## Adoption and getting started

For now, clone the source to inspect, test or contribute to the foundation. There
is no published npm package, installable Factory CLI or production adoption path.
The intended model is a separate local factory checkout working against explicitly
authorized product repositories, using the developer's accounts rather than a
shared hosted credential service.

Use Node.js **24 LTS** and npm **11**. If nvm is already installed, `nvm install`
and `nvm use` select the version in [.nvmrc](.nvmrc).

```sh
git clone https://github.com/djb123/agentic-software-factory.git
cd agentic-software-factory
node --version
npm --version
npm ci
npm run check
```

Cloning currently requires repository access while visibility remains private.
The package retains `private: true`. Installation rejects unsupported runtimes;
see [runtime recovery guidance](docs/engineering-standards.md#development-and-dependencies).
Normal quality checks need no Codex installation, authentication or live model calls.

| Command                | Purpose                                       |
| ---------------------- | --------------------------------------------- |
| `npm run check`        | Run all quality gates                         |
| `npm run typecheck`    | Check source and tests with strict TypeScript |
| `npm run lint`         | Run ESLint with zero warnings allowed         |
| `npm run format:check` | Check formatting                              |
| `npm run format`       | Apply formatting                              |
| `npm test`             | Run deterministic tests                       |
| `npm run build`        | Compile source to ignored `dist/`             |
| `npm run spike:codex`  | Explicit live model demonstration             |

### Optional live experiment

The spike was tested with Codex CLI **0.172.0** and existing ChatGPT authentication.
It does not implement GitHub authentication or a general Factory command. On a
trusted checkout, with that compatible CLI and your own saved authentication:

```sh
codex --version
codex login status
npm run spike:codex
```

This invokes a live model against a synthetic fixture and is subject to account
availability and usage limits. It prints whitelisted metrics, including a thread
identifier; do not publish raw output. The [spike report](docs/codex-execution-spike.md)
documents the measured run and cleanup limits. No live call is needed to contribute.

### Future CLI illustration — not implemented

```text
factory run --repo owner/product --issue 123
```

This is a proposed interaction only. The executable, flags and workflow are not
available and are not a finalized CLI contract.

## Quality and safe execution

The CI badge reports the default branch. GitHub Actions runs the same quality
gates on PRs and pushes to `main`; verify the exact PR commit before merging.
Manual execution becomes available **after the dispatch-enabled workflow exists
on the default branch**. See [manual CI instructions](docs/engineering-standards.md#manual-quality-runs).

**Do not use the spike for unattended execution on a host with sensitive data.**
An experiment allowed a read outside the selected workspace. Worktrees and
repository instructions are not security sandboxes. Credential access, network
access, escaped processes and resource limits need explicit enforcement before
autonomous operation. Windows execution is unsupported by this spike.

Read [SECURITY.md](SECURITY.md) for reporting guidance and limitations, and the
[release review and launch checklist](docs/public-release-readiness.md) for audit
coverage, accepted risk and proposed governance. Independent review remains
mandatory; the builder's self-review does not replace it.

## Roadmap

1. **Functional Factory:** enforce execution boundaries, then deliver one approved
   issue as a tested, independently reviewed PR through a CLI-first workflow.
2. **Multi-Agent Factory:** specialized agents, managed worktrees, risk-based
   routing, concurrency and bounded revision loops.
3. **Intelligent and Observable Factory:** persistent knowledge, engineering and
   cost metrics, Obsidian integration and a SvelteKit monitoring dashboard.
4. **Reusable Product Factory:** multiple product repositories, reusable
   infrastructure, configurable standards and approved deployment workflows.

## Documentation and contributions

Start with an approved GitHub Issue and follow [AGENTS.md](AGENTS.md) and the
[engineering standards](docs/engineering-standards.md). Use a dedicated branch and
PR. Independent review and human approval are required before merging.

- [Living architecture](docs/architecture.md)
- [Engineering journal](docs/engineering-journal.md)
- [ADR conventions and records](docs/adr/README.md)
- [Public release review](docs/public-release-readiness.md)
- [Dependency licensing review](docs/dependency-licensing.md)

## License and inspiration

Licensed under [Apache License 2.0](LICENSE), approved by the maintainer in
[Issue #7](https://github.com/djb123/agentic-software-factory/issues/7).
Dependencies retain their own licenses; see the [licensing review](docs/dependency-licensing.md).

Inspired by ZazenCodes' [software factory presentation](https://youtu.be/RiaTyJ2POVo)
and [reference architecture](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code-v2).
Implementation is independent; no reference implementation code or skills have
been copied. Verify licensing before any future reuse.

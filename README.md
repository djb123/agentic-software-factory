# Agentic Software Factory

[![Quality checks](https://github.com/djb123/agentic-software-factory/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/djb123/agentic-software-factory/actions/workflows/ci.yml)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

A local-first engineering platform in development: turn approved GitHub
Issues into tested, independently reviewed pull requests using OpenAI Codex and
deterministic TypeScript orchestration. Humans retain merge authority.

**Status: guided local demo.** Run `factory demo` to try discovery, refinement,
exact review and simulated publication. `factory discover` previews idea intake
without analysis or storage; `factory refine <issue>` does not look up live issues.
The complete issue-to-PR
workflow is not implemented. The shared core simulates bounded assignments,
quality gates and revisions; the separate read-only Codex spike does not enable
supervised execution. The source repository is public; the npm package remains
unpublished with `private: true`.

See [Project status](docs/project-status.md) for current capabilities and next priorities.

## Why this project

Engineering automation needs more than generated code. It needs clear requirements,
bounded execution, evidence from quality gates, independent review and a person
accountable for delivery. This project explores those practices as reusable
infrastructure for developers and small teams working across product repositories.

It is also an engineering portfolio: the [journal](docs/engineering-journal.md)
records experiments, failures, review findings and improvements, while
[architecture decisions](docs/adr/README.md) explain the reasoning behind the work.

## What works today

| Implemented                                                                                                                       | Evidence                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Node.js 24 LTS, npm 11, strict TypeScript and reproducible installation                                                           | [Engineering standards](docs/engineering-standards.md)                                                 |
| Type checking, linting, formatting, deterministic tests and compilation in CI                                                     | [Quality workflow](.github/workflows/ci.yml)                                                           |
| Experimental Codex CLI adapter with incremental JSONL parsing, independent schema validation, time/output bounds and cancellation | [Spike report](docs/codex-execution-spike.md)                                                          |
| Synthetic-fixture demo and simulated process tests requiring no live model calls for normal checks                                | [Source](src/codex/) and [tests](tests/)                                                               |
| Shared contracts and deterministic synthetic plan validation; no live execution authority                                         | [Shared domain contracts](docs/shared-domain-contracts.md)                                             |
| Deterministic Auto planning and bounded execution with cooperative simulated workers                                              | [Synthetic execution](docs/synthetic-execution.md)                                                     |
| Exact local validation of eight foundational skill packages and bounded selection in a synthetic caller                           | [Foundational skill catalog](docs/foundational-sdlc-skills.md#implemented-local-catalog-and-selection) |
| Documented review process, security limitations and architectural direction                                                       | [Security policy](SECURITY.md) and [accepted ADR](docs/adr/0002-cli-first-local-first-direction.md)    |

All eight [foundational skills](docs/foundational-skill-authoring.md) are
registered in a reviewed local index. The synthetic caller checks exact versions,
package bytes and assignment budgets; it does not activate skills in a provider
or establish their behavioral effectiveness.

The [bounded discovery core](docs/discovery-core.md) handles new ideas and
existing issues in simulation. The [synthetic publication boundary](docs/discovery-core.md#exact-review-and-synthetic-publication)
keeps content approval separate from write authorization and hands off only
verified fixture issues. The [Factory CLI](docs/factory-cli.md) exposes this flow
through a guided menu and reports local readiness with `factory doctor`.
The [local Control Room](#local-control-room) supports terminal pairing,
readiness checks and accessible session warnings.
Real supervised execution requires separate acceptance;
roadmap entries do not authorize implementation.

## Architecture direction

The diagram shows the **intended architecture**, not an available end-to-end flow.
The shared domain validators, quality gates and experimental CLI adapter exist;
the factory cannot run an issue end to end.

```mermaid
flowchart LR
    Developer[Developer] --> CLI[Factory CLI - simulation today]
    UI[Local Control Room - simulation today] --> Core[Shared TypeScript core]
    CLI --> Core
    Core --> Policy[Deterministic engineering policy]
    Policy --> GitHub[Trusted GitHub adapter]
    Policy --> Acceptance[Verified capability profile and human supervision]
    Acceptance --> Agents[Provider-native harness: Codex first]
    CodexAuth[Developer-owned Codex authentication] --> Agents
    GitHubAuth[Developer-owned GitHub authentication] --> GitHub
    GitHub --> Gates[Automated checks and independent review]
    Gates --> Human[Human merge approval]
```

The factory will run locally and remain independent of product repositories.
Developers will bring their own Codex and GitHub authentication. The CLI and the local SvelteKit / Svelte 5
Control Room share a TypeScript core. Engineering policy, configuration, validation and orchestration will
be shared across both interfaces, with typed execution events defined during core
development. The factory must remain fully usable without the UI. The initial orchestration engine will use conventional TypeScript under
[ADR 0004](docs/adr/0004-conventional-typescript-orchestration.md). Effect remains
an evaluated alternative, not a production dependency. The internal Codex CLI
versus SDK choice, CLI framework and detailed execution architecture remain open.
See the [living architecture](docs/architecture.md) and
[Phase 1 UI decision](docs/adr/0003-phase-1-local-ui-and-shared-core.md).

[ADR 0005](docs/adr/0005-provider-managed-supervised-execution.md) keeps engineering
policy and delivery in the factory and delegates execution and sandbox
enforcement to established harnesses wherever supported. Missing mandatory
capabilities block dispatch. Phase 1 targets human-supervised, explicitly approved
assignments with native approvals retained, not a new agent loop or VM platform.

`factory ui` launches the local shell. The [Control Room boundary](docs/adr/0007-local-control-room-boundary.md)
defines its lifecycle and authorization. Setup, project configuration, execution
monitoring, token metrics, quality gates and PR links remain future work.
The [Phase 1 discovery design](docs/interactive-discovery.md) describes the
interactive flow for new ideas and unclear issues, with draft review and no
interview for complete stories. Phase 2 extends monitoring into richer product
planning and interactive skill workspaces.

## Adoption and getting started

Clone the source to try the simulation or contribute. There is no published npm
package or production adoption path.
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

The public source can be cloned without private repository access. There is no
npm distribution approval; the package retains `private: true`. Installation rejects unsupported runtimes;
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
| `npm run factory --`   | Run the local simulation CLI after building   |
| `npm run spike:codex`  | Explicit live model demonstration             |

### Try the local simulation

```sh
npm run build
node dist/cli/main.js
node dist/cli/main.js doctor
node dist/cli/main.js demo
```

Choose a sample from the menu, or use `demo idea`, `demo 42`, or `demo 42@r1`
in place of `demo` to open one directly. The approved sample (`demo 42@r1`)
skips the interview: enter `review`, then `verify` without a write.

Outside the demo, `discover` only previews intake for your own idea, and
`refine <issue>` reports that live issue lookup is unavailable. Neither opens
a sample. The [CLI guide](docs/factory-cli.md) covers headless replay, optional
local linking and exit codes.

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
documents the measured run and cleanup limits. This is not supervised factory
execution or evidence of equivalent direct CLI permissions. No live call is
needed to contribute.

## Quality and safe execution

The CI badge reports the default branch. GitHub Actions runs the same quality
gates on PRs and pushes to `main`; verify the exact PR commit before merging.
Manual dispatch is available on the default branch and a successful run has been
verified. The active `Protect main` ruleset requires an up-to-date PR and the
GitHub Actions `quality` check; zero platform-required approvals accommodate the
single maintainer. Independent review and explicit human merge approval remain
mandatory. See [current governance and CI evidence](docs/post-launch-verification.md)
and [manual CI instructions](docs/engineering-standards.md#manual-quality-runs).

**Unattended execution is prohibited.** Earlier experiments observed a read
outside the selected workspace and a detached child surviving process-group
cleanup. Worktrees, supervision and CI are not security sandboxes. The
[Issue #32 preflight](docs/isolated-execution-feasibility.md#issue-32-preflight-outcome)
was no-go/deferred, not a successful trial. Neither an external runtime nor future
supervised execution is enabled by these docs.

Read [SECURITY.md](SECURITY.md) for reporting guidance and limitations, and the
[release review and launch checklist](docs/public-release-readiness.md) for audit
coverage and accepted risk. Branch protection cannot distinguish agents and humans
sharing credentials and does not establish execution containment. Independent review remains
mandatory; the builder's self-review does not replace it.

## Roadmap

1. **Functional Factory:** the current synthetic core, skill authoring and catalog
   selection are complete, including [bounded discovery and synthetic publication](docs/discovery-core.md).
   The local simulation CLI, diagnostics and minimal
   [Control Room](#local-control-room) are available. Qualify Codex for supervised execution before
   enabling it. Demonstrate an independently reviewed issue-to-PR flow only
   after execution and trusted GitHub delivery are authorized. Defer external
   containment infrastructure and unattended operation.
2. **Multi-Agent Factory:** specialized agents and reusable skills, managed
   worktrees and supervised parallel execution, risk-based routing, bounded revision loops,
   and richer interactive product planning and decision workspaces: per-question
   threads, durable resumption, story decomposition and dependency planning, and
   interactive prototypes.
3. **Intelligent and Observable Factory:** Obsidian integration and persistent
   engineering knowledge, advanced orchestration visualization, metrics and
   retrospectives, token analytics and supported cost tracking, multi-project monitoring.
4. **Reusable Product Factory:** multi-repository product support, configurable
   engineering standards, reusable application/infrastructure templates, approved
   deployment automation and evaluation of distributable CLI packaging.

Skills are reusable methods; agents own engineering responsibilities, orchestration
controls deterministic policy/state, and tools provide authorized capabilities.
Adopt a small curated skill collection only after relevant licensing, provenance,
scripts, permissions, compatibility, maintenance and security review and measurable
comparison with a baseline. See the [skill evaluation strategy](docs/engineering-standards.md#agent-skill-evaluation).

## Documentation and contributions

Start with an approved GitHub Issue and follow [AGENTS.md](AGENTS.md) and the
[engineering standards](docs/engineering-standards.md). Use a dedicated branch and
PR. Independent review and human approval are required before merging.

- [Living architecture](docs/architecture.md)
- [Architecture synthesis and proposed design](docs/architecture-synthesis.md)
- [Engineering journal](docs/engineering-journal.md)
- [ADR conventions and records](docs/adr/README.md)
- [Public release review](docs/public-release-readiness.md)
- [Post-launch governance and CI verification](docs/post-launch-verification.md)
- [Dependency licensing review](docs/dependency-licensing.md)

## License and inspiration

Licensed under [Apache License 2.0](LICENSE), approved by the maintainer in
[Issue #7](https://github.com/djb123/agentic-software-factory/issues/7).
Dependencies retain their own licenses; see the [licensing review](docs/dependency-licensing.md).

Inspired by ZazenCodes' [software factory presentation](https://youtu.be/RiaTyJ2POVo)
and [reference architecture](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code-v2).
Implementation is independent; no reference implementation code or skills have
been copied. Verify licensing before any future reuse.

## Local Control Room

For daily offline simulation, [build and launch the desktop app](docs/desktop-validation.md).
It uses the same Discovery fixtures through exact review. The following
instructions apply to the paired browser.

After `npm ci` and `npm run build`, run `node dist/cli/main.js ui` in a private
foreground terminal. Pair with the terminal code to see local readiness. In
[Discovery](docs/control-room-slice-2.md), answer sample questions, explore
trade-offs and inspect the exact proposed issue without approving it. No providers connect and nothing is written to GitHub. See
the [CLI launch instructions](docs/factory-cli.md#open-the-local-control-room).

The Control Room uses the compiled Simar UI stylesheet by **Chris Simari**
with native HTML and Svelte 5 interactions. See the [pinned CSS provenance,
license and third-party notices](control-room/vendor/simar-ui/README.md).

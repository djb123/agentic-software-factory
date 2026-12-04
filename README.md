# Agentic Software Factory

A product-independent software factory that will turn GitHub Issues into tested,
independently reviewed pull requests using specialized OpenAI Codex agents and
deterministic TypeScript orchestration. Humans approve every merge.

## Goals

- Gain practical experience in agentic engineering and technical leadership.
- Build a reusable foundation for multiple micro-SaaS products.
- Document decisions, experiments and outcomes as a professional portfolio case study.

## Current scope

Issue [#1](https://github.com/djb123/agentic-software-factory/issues/1) establishes
documentation, a strict TypeScript development environment and automated quality
gates. The source module and smoke test validate the toolchain.
Issue [#3](https://github.com/djb123/agentic-software-factory/issues/3) hardens the
engineering guidance and CI Action references, enforces supported runtime versions
during installation and documents repository governance limitations.
Issue [#4](https://github.com/djb123/agentic-software-factory/issues/4) adds a
bounded read-only Codex CLI spike with independent response validation, simulated
process tests and a separately invoked live demonstration. Issue ingestion,
production orchestration and deployment remain future work. See the
[measured findings and security limitations](docs/codex-execution-spike.md).

## Getting started

Install Node.js **24 LTS** (see [.nvmrc](.nvmrc)) with npm 11. If you already use
nvm, run `nvm install` and `nvm use` in this repository. Then:

```sh
npm ci
npm run check
```

`npm ci` installs the versions recorded in [package-lock.json](package-lock.json).
The package is private. Ajv validates structured Codex responses; its dependency
rationale is recorded in the [proposed ADR](docs/adr/0001-codex-spike-validation.md).
Installation rejects unsupported Node.js or npm versions through strict engines;
see [runtime guidance](docs/engineering-standards.md#development-and-dependencies)
for recovery instructions and limitations.

| Command                | Purpose                                       |
| ---------------------- | --------------------------------------------- |
| `npm run typecheck`    | Check source and tests with strict TypeScript |
| `npm run lint`         | Run ESLint with zero warnings allowed         |
| `npm run format:check` | Check formatting with Prettier                |
| `npm run format`       | Apply formatting                              |
| `npm test`             | Run deterministic tests without live Codex    |
| `npm run build`        | Compile source into `dist/`                   |
| `npm run check`        | Run all quality gates                         |
| `npm run spike:codex`  | Explicit live ChatGPT-authenticated CLI demo  |

GitHub Actions runs the same checks after `npm ci` for pull requests and pushes
to `main`. CI configuration does not itself enforce branch protection; repository
administrators must require passing checks and independent review before merge.
The current private-repository plan does not expose branch protection or rulesets;
see the [availability evidence and interim process](docs/engineering-standards.md#branch-controls-and-single-maintainer-governance).

## Architecture principles

- GitHub Issues are the source of truth; implementation follows approved specifications.
- TypeScript and Node.js provide deterministic orchestration when implemented.
- Specialized Codex agents use reusable skills and receive least-privilege permissions.
- Independent review, automated quality gates and human merge approval are required.
- Worktrees isolate code changes; explicit filesystem and execution boundaries provide security.
- Future concurrency uses risk-based routing and bounded revision loops.
- Persistent engineering knowledge, execution metrics, observability and cost tracking
  make outcomes measurable.
- Factory infrastructure remains independent of any product.

See [architecture](docs/architecture.md) for selected technologies, undecided
candidates and planned agent roles. UI and UX review remain separate disciplines.

## Roadmap

1. **Functional Factory:** transform one issue into a tested, independently reviewed PR.
   This bootstrap establishes its foundation only.
2. **Multi-Agent Factory:** specialized agents, worktree isolation, concurrent
   execution, risk-based routing and bounded revision loops.
3. **Intelligent and Observable Factory:** persistent knowledge, Obsidian integration,
   engineering metrics, cost tracking and a SvelteKit monitoring dashboard.
4. **Reusable Product Factory:** multiple product repositories, reusable infrastructure,
   configurable engineering standards and automated deployments.

## Project documentation

- [Agent instructions](AGENTS.md)
- [Living architecture specification](docs/architecture.md)
- [Engineering standards](docs/engineering-standards.md)
- [Engineering journal](docs/engineering-journal.md)
- [Architecture decision record conventions and template](docs/adr/README.md)

## Inspiration

Inspired by ZazenCodes' [software factory presentation](https://youtu.be/RiaTyJ2POVo)
and [reference architecture](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code-v2).
Implementation is independent and uses OpenAI Codex. No reference code or skills
have been copied; verify applicable licensing before any future reuse.

# Living architecture specification

Status: experimental foundation with a bounded Codex spike; product direction
approved by [Issue #7](https://github.com/djb123/agentic-software-factory/issues/7).
Update this specification as approved issues change the architecture; capture
significant decisions using [ADRs](adr/README.md).

## Purpose and principles

The factory will transform approved GitHub Issues into tested, independently
reviewed pull requests across product repositories. It supports practical learning,
reusable micro-SaaS development and a documented engineering portfolio.

Requirements originate in GitHub Issues. Implementation is spec-driven and remains
independent of a particular product. Deterministic TypeScript/Node.js code will
control execution; specialized OpenAI Codex agents will perform bounded tasks
using reusable skills. Independent review, automated gates and human approval
before merging are mandatory.

Future execution must use least-privilege permissions, worktree code isolation,
risk-based agent selection and bounded revision loops. Persistent engineering
knowledge, execution metrics, observability and cost tracking must support
evaluation of reliability and cost.

## Implemented foundation

- Private npm package with an npm lockfile; Ajv 8 and its transitive runtime
  dependencies support the Issue #4 spike's response validation.
- Node.js 24 LTS baseline and strict TypeScript with native ESM/NodeNext resolution.
- Source in `src/`, deterministic smoke and spike tests in `tests/`, compiled
  source in ignored `dist/`.
- Vitest, ESLint and Prettier as development tools.
- CI for pull requests, main pushes and manual dispatch: locked dependency
  installation, type checking, linting, formatting checks, tests and compilation.
  Manual dispatch requires the updated workflow on the default branch first.
- Repository guidance, engineering standards, a journal and ADR conventions.

Issue [#3](https://github.com/djb123/agentic-software-factory/issues/3) adds enduring
agent guidance, immutable Action pins and installation-time runtime enforcement
through npm strict engines. The [engineering standards](engineering-standards.md)
record pin maintenance, runtime rationale and branch-governance recommendations.
The Issue #3 read-only evaluation found that the private repository's plan rejected
branch protection and ruleset API access; independent review and human merge
authority rely on the documented manual process. No remote governance settings
were changed.

The bootstrap module exports only the factory name so the smoke test can exercise
TypeScript module loading. It performs no factory execution or integrations.
The main TypeScript configuration checks source and tests; the build configuration
emits only source. Node.js 24 matches the LTS baseline and dependency engines.
TypeScript is constrained to a release range supported by the lint adapter.

## Issue #4 experimental execution baseline

The [Codex CLI spike](codex-execution-spike.md) implements one explicitly requested,
read-only task using Node.js child processes. The CLI adapter, incremental JSONL
parser, independent Ajv response validation and process lifecycle policy are small
separate modules. Results distinguish success, failure, timeout, cancellation and
invalid responses. Tests use simulated processes; the live command is separate.
Pre-launch cancellation guards prevent spawning after preparation is cancelled;
the JSONL parser rejects malformed UTF-8. The demonstration separately compares
schema-valid response values with its known fixture before reporting success.

This is the conventional TypeScript baseline for a later approved experiment,
not a production orchestrator or a final CLI/SDK choice. The
[proposed validation ADR](adr/0001-codex-spike-validation.md) records the dependency
choice. Effect, SDK adoption, retries, issue ingestion and specialized agents remain
unimplemented. The measured sibling read under the read-only sandbox demonstrates
why autonomous execution still requires separately approved filesystem containment.

## Approved product direction — Issue #7

The [accepted direction ADR](adr/0002-cli-first-local-first-direction.md) establishes
a CLI-first developer experience and local-first execution. The factory will live
independently of product repositories and act only against explicitly authorized
targets. Developers bring their own Codex and GitHub authentication; no shared
hosted credential service is selected. Local-first does not mean offline: external
services receive requests, and authentication/data handling needs explicit policy.

A shared TypeScript core will contain deterministic engineering policy, with
future CLI and dashboard interfaces using the same core. Keep interfaces, domain
policy and service adapters separate. This is a direction for future work, not
implemented packaging or a production execution design.

Explicit filesystem, process, credential and network/service boundaries must be
enforced and tested before autonomous execution. Independent review and human
merge authority remain mandatory. Worktrees and instructions provide no substitute
for those boundaries. CLI versus SDK, Effect, a CLI framework and production
execution architecture remain undecided; this issue installs or evaluates none.

## Intended execution flow

This is a roadmap, not an implemented pipeline:

1. Intake an issue and assess its risk and specification completeness.
2. Resolve requirements and architecture decisions before implementation.
3. Build within authorized filesystem and service boundaries.
4. Run QA, security and independent code review; add separate UI and UX reviews
   when the work affects an interface or user experience.
5. Allow bounded revisions, then submit a PR with evidence or report a blocker.
6. Obtain human approval before merging.

Business logic must stay separate from external service integrations. Validate
external inputs at boundaries and make failures explicit and actionable. Future
orchestration must define retry limits and escalation behavior in its own approved
specification rather than assuming them here.

## Planned engineering agents

| Agent                         | Intended responsibility                                    |
| ----------------------------- | ---------------------------------------------------------- |
| Intake and Risk Assessment    | Assess requirements, risk and review needs                 |
| Specification Writer          | Produce precise requirements and acceptance criteria       |
| Architect                     | Maintain boundaries and record architectural decisions     |
| Builder                       | Implement the approved specification                       |
| QA Engineer                   | Verify acceptance criteria and test evidence               |
| Code Reviewer                 | Independently assess correctness and maintainability       |
| Security Reviewer             | Review permissions, trust boundaries and sensitive data    |
| UI Reviewer                   | Review visual presentation and interface consistency       |
| UX Reviewer                   | Review workflows, usability and interaction clarity        |
| Platform Engineering / DevOps | Maintain delivery infrastructure and operational practices |
| Documentation and Knowledge   | Preserve decisions, observations and reusable knowledge    |

UI and UX review are separate disciplines. These roles do not create agents or
select a programmatic execution mechanism in this bootstrap.

## Technology decisions

| Selected technology      | Intended use                                            |
| ------------------------ | ------------------------------------------------------- |
| TypeScript and Node.js   | Deterministic orchestration and development environment |
| OpenAI Codex             | Engineering agent execution in future issues            |
| GitHub and GitHub Issues | Source control, requirements, PRs and quality gates     |
| SvelteKit / Svelte 5     | Future interfaces and monitoring dashboard              |
| Obsidian                 | Future knowledge management                             |
| Cloudflare               | Preferred hosting platform for future products          |

The following candidates remain **undecided**, with no installation,
implementation or evaluation included here:

- Effect for selective orchestration and concurrency.
- Codex CLI versus SDK integration.
- Alchemy for infrastructure as code.
- Wrangler and Terraform as infrastructure alternatives.
- Cloudflare D1 and R2 for future product infrastructure.
- PlanetScale if PostgreSQL is required.
- Playwright for future browser-based testing.

Selected future technologies are not dependencies of this bootstrap either.

## Phased delivery

1. **Functional Factory:** transform one GitHub Issue into a tested, independently
   reviewed PR through a CLI-first workflow after enforcing execution boundaries.
   The current foundation and spike do not implement this pipeline.
2. **Multi-Agent Factory:** specialized agents, worktree isolation, concurrent
   execution, risk-based routing and bounded revision loops.
3. **Intelligent and Observable Factory:** persistent knowledge, Obsidian integration,
   engineering metrics, cost tracking and a SvelteKit monitoring dashboard.
4. **Reusable Product Factory:** multiple product repositories, reusable infrastructure,
   configurable engineering standards and automated deployments.

## Security and execution boundaries

Git worktrees isolate code changes but are **not security sandboxes**. They do not
prevent reading other files, accessing credentials, running processes or using the
network. Future execution must explicitly enforce and test appropriate filesystem
boundaries and least-privilege service access. Repository instructions alone do
not enforce those restrictions.

An initial interactive Codex session searched outside the repository while
discovering agent instruction files. This observation is recorded in the
[engineering journal](engineering-journal.md); a later execution-boundary issue
must define and test enforcement before autonomous execution is introduced.

CI uses read-only repository access and no application secrets. Branch protection,
independent review and human merge approval are repository governance requirements.
Applying remote settings requires separate, explicit human approval. The
[release checklist](public-release-readiness.md) documents proposed controls only;
[SECURITY.md](../SECURITY.md) records current execution and reporting limitations.

## Explicit non-goals

The bootstrap did not implement programmatic Codex execution. Issue #4 adds only
the bounded execution spike described above. It does not implement issue ingestion,
agent orchestration, automated worktree management, Effect evaluation or
implementation, databases, Cloudflare deployment, Obsidian integration, a
dashboard or a micro-SaaS product.

## Reference and licensing

The maintainer approved Apache License 2.0 in Issue #7. The package remains private;
see [LICENSE](../LICENSE) and the [dependency review](dependency-licensing.md).

Inspiration: [ZazenCodes' presentation](https://youtu.be/RiaTyJ2POVo) and
[reference implementation](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code-v2).
Implement independently using OpenAI Codex. Verify applicable licensing before
copying any reference code or skills; none are copied by this bootstrap.

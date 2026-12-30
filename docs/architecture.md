# Living architecture specification

Status: functional simulation CLI, shared domain and synthetic execution engine with a separate experimental Codex spike and local Control Room Discovery through exact review; product direction
approved by [Issue #7](https://github.com/djb123/agentic-software-factory/issues/7),
with Phase 1 interfaces defined by [Issue #9](https://github.com/djb123/agentic-software-factory/issues/9),
lightweight discovery direction accepted in [ADR 0006](adr/0006-phase-1-lightweight-discovery.md),
and supervised execution direction approved by [Issue #33](https://github.com/djb123/agentic-software-factory/issues/33).
No new live execution is enabled.
Update this specification as approved issues change the architecture; capture
significant decisions using [ADRs](adr/README.md).

## Purpose and principles

The factory will transform approved GitHub Issues into tested, independently
reviewed pull requests across product repositories. It supports practical learning,
reusable micro-SaaS development and a documented engineering portfolio.

Requirements originate in GitHub Issues. Implementation is spec-driven and remains
independent of a particular product. Deterministic TypeScript/Node.js code will
orchestrate assignments; established provider harnesses will execute them.
Provider-backed assignments will compose engineering
responsibilities and reusable skills. Independent review, automated gates and human approval
before merging are mandatory.

Future execution must use least-privilege permissions, worktree code isolation,
risk-based agent selection and bounded revision loops. Persistent engineering
knowledge, execution metrics, observability and cost tracking must support
evaluation of reliability and cost.

## Implemented foundation

- Public source repository; unpublished npm package retaining `private: true`
  with an npm lockfile. Ajv 8 and its transitive runtime
  dependencies support the Issue #4 spike's response validation.
- Node.js 24 LTS baseline and strict TypeScript with native ESM/NodeNext resolution.
- Source in `src/`, deterministic smoke and spike tests in `tests/`, compiled
  source in ignored `dist/`.
- Vitest, ESLint and Prettier as development tools.
- CI for pull requests, main pushes and manual dispatch: locked dependency
  installation, type checking, linting, formatting checks, tests and compilation.
  Manual dispatch is available on the default branch and has passed there.
- Repository guidance, engineering standards, a journal and ADR conventions.
- Versioned shared domain contracts and pure, synthetic plan validation under
  [Issue #24](https://github.com/djb123/agentic-software-factory/issues/24).
- Deterministic Auto planning and an in-memory synthetic engine under
  [Issue #26](https://github.com/djb123/agentic-software-factory/issues/26) and
  [Issue #28](https://github.com/djb123/agentic-software-factory/issues/28).
- A [reviewed local skill catalog](foundational-sdlc-skills.md#implemented-local-catalog-and-selection)
  and opt-in, catalog-backed synthetic caller under [Issue #42](https://github.com/djb123/agentic-software-factory/issues/42).

Issue [#3](https://github.com/djb123/agentic-software-factory/issues/3) adds enduring
agent guidance, immutable Action pins and installation-time runtime enforcement
through npm strict engines. The [engineering standards](engineering-standards.md)
record pin maintenance, runtime rationale and current branch governance.
The historical Issue #3 evaluation found private-plan API restrictions; the
post-launch read-only verification now confirms an active default-branch ruleset,
required PRs, the up-to-date `quality` check and force-push/deletion protections.
See [dated configuration and workflow evidence](post-launch-verification.md).
Independent review and human merge approval remain mandatory despite zero
platform-required approving reviews. Issue #9 changes no remote settings.

The source entry point exports the shared contracts, validation, Auto planner,
synthetic runner and an explicit local catalog loader. Importing it does not load
packages; the catalog is separate from the pure domain and performs no external
execution or integrations.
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
unimplemented in the adapter. The measured sibling read under the read-only sandbox demonstrates
why autonomous execution still requires separately approved filesystem containment.

## Issue #11 common experimental foundation

The isolated [Effect bake-off foundation](../experiments/effect-bakeoff/README.md)
defines neutral contracts, deterministic synthetic services, explicit experimental
policy, reusable behavioral assertions, evaluation anchors and separate candidate
handoffs. Exact Effect 4.2.1 is a verified experimental development dependency;
its compatibility, provenance, licensing and dependency evidence are recorded
[with the experiment](../experiments/effect-bakeoff/dependency-verification.md).
It is not imported into existing runtime code. The base typecheck includes
experiments, while the production-oriented build continues to emit only `src`.

The original approved foundation is
`5ac0b5b9d8faa75dd42220e202c882c0d62e831e`. Two incomplete local candidates
reportedly passed 56/61 first-trial common cases. Assignment 2F independently
reproduces and corrects a shared test-driver coordination gap using service
fragments; it does not inspect or rerun either candidate. The
[correction record](../experiments/effect-bakeoff/foundation-correction.md)
preserves the history, scope and fairness conditions. The driver now rechecks
observable coordination progress before virtual-time advancement within a bounded
checkpoint loop. Fixture/oracle/probe tests do not establish candidate acceptance.
At the Assignment 2F checkpoint, independent correction review, human approval
and actual candidate reruns were still required. Comparison and the human
architecture decision followed in Assignment 3 below.

Assignment 3 collected both frozen candidates from the approved corrected
foundation `a02166352da036d1b0c9bf0f2d60e917b84d2dc0`. The combined 311-test
baseline passed. Independent supplementary verification found an unsolicited
service cancellation incorrectly attributed to a human in Candidate B and stopped
for review at preserved commit `b40956dadea57e9eaf10c403308d7497bddbfa74`.
Independent review confirmed R1; the human authorized a narrow B correction on the
comparison branch only. The unchanged supplementary suite now passes 20/20 and
the full check passes 331 tests, with two performance tests intentionally skipped.
The [comparative report](../experiments/effect-bakeoff/reviewer/REPORT.md) retains
both histories and the approved measurement deferral.
[ADR 0004](adr/0004-conventional-typescript-orchestration.md) records explicit
human approval of **conventional TypeScript for the initial production
orchestration engine**, replacing the earlier selective Effect proposal after
review of the final evidence. Both candidates passed, but A scored higher in
several review categories, B needed the additional correction, and Effect showed
no net engineering advantage for the initial engine. Maintainer familiarity,
readability and reduced framework coupling favor A. Preserve framework-independent
orchestration contracts and conventional provider boundaries so the implementation
remains replaceable. The original candidate branches remain unchanged.

Effect 4.2.1 remains solely an experimental development dependency for reproducing
the experiment; it must not enter production code. Reconsider selective use if
complex execution graphs, recurring concurrency/cancellation defects, increasingly
complicated resource lifecycles or excessive retry/recovery duplication establish
a concrete need. Reconsideration requires evidence and a new human decision.
PR #16 has been merged and Issue #11 closed. The accepted decision implements
no production engine.

Existing adapter implementation, tests and execution-containment limitations
remain unchanged. No live experimental execution or new security permission is
part of this foundation.

## Approved product direction — Issue #7

The [accepted direction ADR](adr/0002-cli-first-local-first-direction.md) establishes
a CLI-first developer experience and local-first execution. The factory will live
independently of product repositories and act only against explicitly authorized
targets. Developers bring their own Codex and GitHub authentication; no shared
hosted credential service is selected. Local-first does not mean offline: external
services receive requests, and authentication/data handling needs explicit policy.

A shared TypeScript core will contain deterministic engineering policy, with
future CLI and local UI interfaces using the same core. Keep interfaces, domain
policy and service adapters separate. This is a direction for future work, not
implemented packaging or a production execution design.

Explicit filesystem, process, credential and network/service boundaries must be
enforced and tested before autonomous execution. Independent review and human
merge authority remain mandatory. Worktrees and instructions provide no substitute
for those boundaries. Issue #7 did not decide CLI versus SDK, Effect, a CLI
framework or production execution architecture, and installed or evaluated none.
The subsequent Issue #11 decision above selects conventional TypeScript for the
initial orchestration engine while preserving those execution boundaries.

## Approved Phase 1 interface direction — Issue #9

[ADR 0003](adr/0003-phase-1-local-ui-and-shared-core.md) extends ADR 0002 without
replacing its CLI-first, local-first, developer-owned authentication or product
independence principles. After the functional CLI workflow, Phase 1 delivers a
minimal local SvelteKit application using Svelte 5, launched by the
`factory ui` command. The factory must remain fully usable through the CLI alone.
The simulation CLI and interactive Control Room Discovery exist. Under ADR 0005,
the initial UI can use simulation after the CLI; it need not wait for real provider dispatch.

The minimal UI scope is:

- Application shell and navigation; initial setup wizard.
- Runtime, dependency and authentication readiness checks.
- Project and repository configuration.
- Basic execution progress and stage status.
- Input, cached input and output token metrics when available.
- Quality gate results; errors, blockers and pull request links.
- Under the Issue #41 roadmap direction, fixture-based Refine Story and New Idea
  entry points over the same discovery core as the CLI.

### Shared core and typed execution events

Continue defining typed execution events and explicit
boundaries between the core, service adapters and interface adapters. Engineering
policy, configuration, validation and orchestration belong to the shared TypeScript
core and must not be duplicated in CLI and UI code. Interfaces render core state
and submit validated commands; service adapters translate external responses into
validated domain results. The experimental Codex JSONL parser is not yet this
factory-wide event contract. The runner returns a bounded,
[typed synthetic lifecycle trace](synthetic-execution.md#evidence-usage-and-events)
without choosing a CLI/UI transport.

Future specifications must define event contracts for execution identity, stage
transitions, available token usage, gate results, errors, blockers and PR links.
Keep unavailable metrics absent rather than inventing zero values or unsupported
monetary costs. Define state/event delivery and reconnection behavior explicitly
so attaching a UI does not require rewriting orchestration. Transport, persistence
and core packaging remain design work for approved implementation issues.

Local server lifecycle (startup, shutdown and ownership), authorization even on a
local host, sensitive-data filtering/storage/display and duplicate-execution
prevention across CLI/UI sessions require explicit design before implementation
and validation before adoption. Do not assume localhost, worktrees or shared
credentials establish containment or human approval. UI and UX reviews remain
separate disciplines.

### Accepted Control Room boundary — Issue #54

[ADR 0007](adr/0007-local-control-room-boundary.md) specifies a foreground
`factory ui` launch of a built SvelteKit application, loopback-only HTTP with
explicit terminal-to-browser pairing, and a server-owned fixture session over
the existing controller. The browser displays projections and sends intents;
the exact preview, approval, write authorization and read-back remain with the
trusted application. The first shell shows actual local readiness and demo
entry points, not credential checks or live execution. See the
[implementation slices](local-control-room.md#implementation-slices-and-review-gates)
and [threat model](local-control-room-threat-model.md). The maintainer accepted
the design after final independent architecture and security review.
[Issue #56](https://github.com/djb123/agentic-software-factory/issues/56) implements
only the first slice: foreground launch, terminal pairing, setup/readiness and
empty states. [Slice 2](control-room-slice-2.md)
adds one launch-local fixture owner and bounded receipts. The same controller
as the CLI admits decisions and generates drafts. Only an explicit review
command returns issue details; no approval or publication handle crosses HTTP.
For launch verification see the [Slice 1 implementation and verification notes](control-room-slice-1.md).
The [Issue #58 evaluation](control-room-pairing.md) recommends retaining manual
pairing and testing expiry warnings; it changes neither policy nor runtime.
[Issue #67](control-room-session.md#pair-once) implements manual entry and
recovery. Only the shell groups raw hex; the launcher still accepts grouped
codes only, with the same proof, attempt budget and deadlines.
[Issue #68](control-room-session.md#what-ends-next) adds protected timing
snapshots and document-local deadline warnings. Only the launch owner admits
requests; local countdowns never renew access or authorize a view.
The [Issue #64 design](control-room-session.md) separates warnings from
[accepted ADR 0008](adr/0008-active-use-renewal.md). For local simulation only,
meaningful interaction or **Stay connected** may reset idle under server
control. Reassess before live integrations. Issue #69 implements renewal; the duration trial remains separate.

### Proposed desktop direction — Issue #77

The maintainer selected Electron for daily local use. [Proposed ADR 0009](adr/0009-desktop-first-control-room.md)
would change the CLI-first sequencing above. The [migration plan](desktop-control-room.md)
places the existing Discovery owner in the desktop main process. A packaged
Svelte renderer would request synthetic actions through a restricted preload
bridge. The CLI remains independent and the browser retains its paired launcher.
The proposed desktop host would select untimed in-memory samples at both
owner and controller layers. A document-wide command sequence would reject
replays after receipt eviction while allowing repeated samples.
No desktop runtime ships today. Design acceptance and implementation approval
are separate decisions.

## Phase 1 lightweight issue refinement and discovery

The [Issue #41 design](interactive-discovery.md) brings a short intake, decision
and draft-review experience forward from richer Phase 2 workspaces. Issue #45
implements the [bounded TypeScript core](discovery-core.md) for fixtures only.
The simulation CLI and eventual local UI share this core. Well-defined stories bypass the
interview; clarification resolves material decisions in dependency order.
The existing specification skill owns criterion authoring. Discovery can prepare
a reviewable draft; its commands and views cannot authorize publication,
planning or dispatch.

Issue #47 adds a [trusted fixture owner](discovery-core.md#exact-review-and-synthetic-publication)
over that same session. It binds explicit synthetic content approval and a
distinct one-shot create/update authorization to an immutable preview and checks
current source and evidence. An exact read-back is required before the fixture
hands off the unchanged `WorkItemSnapshot` shape, including for an existing
baseline with no write. Assessment and plan authorization stay separate. Draft
state, decisions and publication stay outside the execution DAG.

The [Factory CLI](factory-cli.md) separates real intent from local examples.
`discover` offers a bounded idea intake preview without analyzing or retaining
the input; `refine` reports that live issue access is unavailable. Neither opens
a discovery session. `demo` explicitly selects a sample and guides the user
through the current question or next review step. It binds numbered choices to
the rendered view and revision. Legacy discovery/refinement fixture selectors
are accepted only for headless replay.

The terminal and bounded JSON replay adapters use one trusted controller holding
the existing discovery session and publication owner. The adapters translate
input and render the derived view; the owners retain revision checks, review
eligibility and publication policy. Demo fixtures supply requests, synthetic
responses and an in-memory issue adapter. Doctor reports only local runtime and
simulation capabilities. No provider activation, live integration or UI was
introduced.

GitHub remains authoritative for real approved work items, but the fixture does
not access it or establish real conditional-write semantics. Real model
interaction, GitHub access and trusted PR delivery have separate prerequisites.
ADR 0006 changes sequencing, not security controls or authorization.

## Phase 2 interactive skill workspaces

Phase 2 will extend the basic monitoring and story refinement UI into richer
workspaces. The proposed product planning room includes per-question threads,
durable resumable sessions, advanced story decomposition and dependency planning,
and interactive prototypes. Other workspaces can support architecture decisions,
review resolution, risk acceptance and controlled execution resumption. They
must use shared policy and explicit authorization/state transitions; displaying
a decision does not grant execution or merge authority. Approved Obsidian
knowledge integration remains Phase 3. The roadmap authorizes no implementation.

## Assignments, responsibilities and skills

- **Assignments** compose explicit responsibilities, selected skills and context,
  evidence declarations, permission intent and capability/effort requirements.
- **Named roles** are reusable presets, not identities or exclusive expertise.
- **Skills** are reusable methods for performing engineering tasks.
- **Orchestration** owns deterministic execution, policy and state management.
- **Tools** provide capabilities within authorized execution boundaries.

Consolidate compatible responsibilities where trusted policy permits, not at the
expense of independent verification or mandatory specialist coverage. Compare
quality and actual usage per accepted story, including revisions, failed attempts
and human effort; do not equate lower agent count with lower delivery cost.

The [foundational SDLC skills evaluation](foundational-sdlc-skills.md) recommends
six portable methods, exact-version selection from a reviewed local catalog, and
baseline comparisons. It is static research, not adoption or provider acceptance.
Issue #24 registers only synthetic skill references. Issues #37 and #39 author
all six initial [standalone methods](foundational-skill-authoring.md) after
maintainer approval. Issue #42 validates those packages against the checked-in
[index](../src/skills/foundational-index.ts) and snapshots only reviewed text and
identities. Issue #61 adds two independently selectable methods: `ui-review`
assesses visual presentation and `ux-review` follows task completion and
recovery. Each is relevant only to its namesake responsibility. Registration
does not route either skill or change assignment compatibility. The
[synthetic caller](../tests/fixtures/catalog-story.ts) configures
existing policy and Auto routes, then checks exact selections against catalog
relevance and an explicit count/byte budget. It hands the unchanged runner only
the normal plan and policy, not instruction bodies or a catalog handle. Existing
coverage, grants, approval, context and gates remain authoritative. The packages
have not been behaviorally validated. Knowledge is separately approved context;
neither context nor skills grant permissions.

## Issue #24 shared domain foundation

The [contract guide](shared-domain-contracts.md) describes approved work-item
snapshots, composed assignments, explicit evidence and usage, and deterministic
validation against separate trusted policy and authorization. The source is
conventional TypeScript with no experiment, Effect or integration imports.
The lean and higher-risk fixtures illustrate proportional effort without weakening
review policy. The validator neither dispatches assignments nor enforces runtime
boundaries. Security validation progresses separately; live autonomy remains prohibited.

## Issue #26 synthetic Auto planning

The shared core now [proposes Auto teams](shared-domain-contracts.md#deterministic-auto-planner)
from caller-attested signals for an exact approved synthetic story. A small rule
table adds required coverage to baseline policy and composes compatible
responsibilities without dropping permission needs. Auto returns the validated
plan, effective requirements and a structured “Why this team?” rationale for
future CLI and Control Room consumers, or a typed blocker. Neither a ready
proposal nor planned session separation implies live authority or enforcement.
[Issue #21](https://github.com/djb123/agentic-software-factory/issues/21) remains
the design backlog for selectable profiles and evaluation of actual cost and quality.

## Issue #28 synthetic execution

The [synthetic runner](synthetic-execution.md) revalidates proposals against
separate effective policy and exact approval. It snapshots checked inputs,
schedules dependency-ready assignments in stable order, and keeps attempts,
concurrency, overall timing and trace size bounded. It uses conventional
TypeScript, with per-attempt abort signals, a shared run deadline, explicit
terminal cause arbitration and a join of cooperative worker calls.

The runner checks outcome identity, declared evidence and blocking findings
before reporting synthetic readiness for human review. It does not bridge to
Codex, execute quality commands, verify real artifacts, install skills, acquire
external resources or provide any live execution authorization.

[Issue #30](https://github.com/djb123/agentic-software-factory/issues/30) extends
that runner with an opt-in mandatory gate policy and bounded correction cycles.
An eligible negative verification or gate report can request an in-scope
correction; only the engine advances the revision. Each revision replays the
same authorized DAG with fresh independent sessions before running all mandatory
gates on that revision. Gates and workers use the same stop arbitration,
cooperative ownership and story deadline; retries and corrections share the
whole-story per-assignment attempt ceiling. Earlier reports remain historical
and cannot satisfy current-revision coverage. Synthetic readiness is not real
acceptance, CI, delivery or approval to merge.

## Intended execution flow

This is a roadmap, not an implemented pipeline:

1. Check intake completeness; refine an unclear issue or turn a new idea into
   a draft when needed. Skip the interview for a well-defined issue.
2. Resolve material requirements and architecture decisions, approve and verify
   the authoritative issue snapshot, then assess risk and obtain separate
   planning authorization.
3. Run only explicitly approved assignments under the accepted provider profile,
   with a human present and able to stop execution.
4. Run QA, security and independent code review; add separate UI and UX reviews
   when the work affects an interface or user experience.
5. Allow bounded revisions within authorization, then prepare evidence for
   separately authorized draft-PR delivery or report a blocker.
6. Obtain human approval before merging.

Business logic must stay separate from external service integrations. Validate
external inputs at boundaries and make failures explicit and actionable. Future
orchestration must define retry limits and escalation behavior in its own approved
specification rather than assuming them here.

## Example engineering responsibility presets

| Preset                        | Intended responsibility                                    |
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

UI and UX review are separate, traceable disciplines. These examples do not
instantiate agents, authorize actions or select execution mechanisms.

## Technology decisions

| Selected technology      | Intended use                                                |
| ------------------------ | ----------------------------------------------------------- |
| TypeScript and Node.js   | Deterministic orchestration and development environment     |
| OpenAI Codex             | First candidate for supervised provider acceptance          |
| GitHub and GitHub Issues | Source control, requirements, PRs and quality gates         |
| SvelteKit / Svelte 5     | Minimal Phase 1 local UI; richer interfaces in later phases |
| Obsidian                 | Future knowledge management                                 |
| Cloudflare               | Preferred hosting platform for future products              |

The following candidates remain **undecided**, with no installation,
implementation or evaluation included here:

- Codex CLI versus SDK integration.
- Alchemy for infrastructure as code.
- Wrangler and Terraform as infrastructure alternatives.
- Cloudflare D1 and R2 for future product infrastructure.
- PlanetScale if PostgreSQL is required.
- Playwright for future browser-based testing.

Selected future technologies are not dependencies of this bootstrap either.

Effect has been evaluated under Issue #11. The initial production orchestration
direction is conventional TypeScript under accepted ADR 0004; Effect remains an
alternative for future selective reevaluation under the triggers above.

## Phased delivery

1. **Functional Factory:** the synthetic core is complete for the current slice.
   The six initial skills are authored and catalog-backed synthetic selection is
   tested. The [discovery and publication contracts](discovery-core.md) are fixture-only.
   The local simulation CLI and diagnostics are available. The
   [Control Room boundary](adr/0007-local-control-room-boundary.md) is accepted;
   the browser supports local samples through review only. Pursue a separately approved
   Codex acceptance milestone before enabling supervised provider execution.
   Demonstrate one approved issue as a
   tested, independently reviewed PR only after execution and trusted GitHub
   delivery are separately authorized. External containment infrastructure and
   unattended execution are deferred, not Phase 1 prerequisites.
2. **Multi-Agent Factory:** specialized agents and reusable skills, managed worktrees
   and supervised parallel execution, risk-based routing, bounded revision loops,
   richer product planning and human decision workspaces with per-question threads,
   durable resumption, advanced decomposition/dependency planning and prototypes.
3. **Intelligent and Observable Factory:** Obsidian integration and persistent
   engineering knowledge, advanced orchestration visualization, engineering metrics
   and retrospectives, token analytics and supported cost tracking, multi-project
   monitoring.
4. **Reusable Product Factory:** multi-repository product support, configurable
   engineering standards, reusable application and infrastructure templates,
   approved deployment automation and evaluation of distributable CLI packaging.

## Architecture synthesis — Issue #17

The [architecture synthesis](architecture-synthesis.md) captures proposed provider
boundaries, product and engineering management, responsibility-based agents,
context assembly, recovery, observability and the Control Room vision. It preserves
accepted ADRs and the CLI-first delivery sequence. Detailed designs remain proposals;
separate approved implementation issues must define contracts, security enforcement
and acceptance criteria. No runtime capabilities are introduced by Issue #17.

## Provider-managed supervised execution — Issue #33

[ADR 0005](adr/0005-provider-managed-supervised-execution.md) makes the factory
responsible for engineering delivery, not for building an agent loop or
virtualization product. The factory owns requirements, deterministic planning,
least-privilege assignment intent, authorized context, worktree coordination,
budgets within demonstrated capabilities, evidence and observability, quality
gates, revisions, and human review and merge governance. Where supported, the
provider harness owns agent and command execution, filesystem/tool sandboxing,
network restrictions, authentication and native permission approvals. Keep
provider details in small capability-oriented adapters, outside the shared core.
The factory checks effective permissions and tools; missing or unknown mandatory
capabilities block execution. Do not weaken restrictions or auto-escalate.

The [security policy](../SECURITY.md#execution-modes-and-authorization) distinguishes
simulation today, proposed supervised execution after separate acceptance, and
prohibited unattended execution. Text-only planning or analysis does not inherently
require a VM; select an environment based on assignment capabilities and risk,
not a role title. The Codex spike is not certification, and Claude and other
harnesses are later candidates, not supported integrations. A direct CLI session
is not equivalent to the proposed supervised path without evidence.

Pipeline-aware policy discovery is a future design topic only: discover inputs
read-only, normalize them in a trusted component and require human approval of
effective policy. CI checks do not enforce worker isolation. This is not an
expansion of [Issue #21](https://github.com/djb123/agentic-software-factory/issues/21).

## Security and execution boundaries

Issue #19 Assignment A adds an isolated conventional TypeScript
[preflight and native containment experiment](native-containment-spike.md).
Dedicated profiles passed the tested synthetic macOS filesystem observations;
the built-in read-only baseline still allowed outside-workspace reads. An owned
detached descendant survived process-group cleanup and continued its heartbeat,
then self-expired with cleanup independently confirmed. Tool network, provider
isolation, external resource quotas and integrations remain unverified. The
prototype fails closed on missing mandatory evidence and never authorizes
autonomy. Its recommendation to evaluate external isolation remains historical;
no fallback, production security boundary or orchestration was selected there.

The [Issue #22 isolation feasibility study](isolated-execution-feasibility.md)
recommends a dedicated Colima/Linux VM with hardened disposable Docker workers
for a separately authorized synthetic evaluation, with a plain Lima VM fallback.
This is a research recommendation, not runtime adoption or an accepted ADR.
Provider authentication/separation, nested sandbox compatibility, lifecycle and
quota enforcement remain gates; live autonomous execution remains prohibited.
The report defines boundaries, primary sources, unknowns and a future experiment;
no runtime installation or containment experiment occurred under Issue #22.
The subsequent [Issue #32 preflight](isolated-execution-feasibility.md#issue-32-preflight-outcome)
was no-go/deferred: no Phase B case ran and the provisioning proposal is withdrawn.
Optional stronger isolation may be evaluated separately when deployment needs
justify it; existing unattended security requirements remain intact.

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
[post-launch verification](post-launch-verification.md) records current controls
separately from the [historical release checklist](public-release-readiness.md);
[SECURITY.md](../SECURITY.md) records current execution and reporting limitations.

## Explicit non-goals

The bootstrap did not implement programmatic Codex execution. Issue #4 adds only
the bounded execution spike described above. It does not implement issue ingestion,
agent orchestration, automated worktree management, Effect evaluation or
implementation, databases, Cloudflare deployment, Obsidian integration, a
dashboard or a micro-SaaS product.

The factory is not an agent execution platform: no mandatory container runtime,
custom hypervisor, VM fork, or runtime provisioning through npm. Issue #33 enables
no real dispatch, provider integration, unattended automation, or security change.

## Reference and licensing

The maintainer approved Apache License 2.0 in Issue #7. The source is public;
the unpublished npm package retains `private: true` until separately approved;
see [LICENSE](../LICENSE) and the [dependency review](dependency-licensing.md).

Inspiration: [ZazenCodes' presentation](https://youtu.be/RiaTyJ2POVo) and
[reference implementation](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code-v2).
Implement independently using OpenAI Codex. Verify applicable licensing before
copying any reference code or skills; none are copied by this bootstrap.

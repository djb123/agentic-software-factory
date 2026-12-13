# Architecture synthesis and knowledge preservation

Status: proposed design direction for [Issue #17](https://github.com/djb123/agentic-software-factory/issues/17).
This document consolidates maintainer discussions following the orchestration
experiment. It is not an implementation specification, an accepted ADR, or a
claim that these capabilities exist.

[Issue #24](https://github.com/djb123/agentic-software-factory/issues/24) implements
only the [synthetic shared domain slice](shared-domain-contracts.md). The broader
design below remains proposed; [Issue #21](https://github.com/djb123/agentic-software-factory/issues/21)
remains a design backlog, not authorization to execute.

**Later direction (Issue #33):** [ADR 0005](adr/0005-provider-managed-supervised-execution.md)
amends the Phase 1 sequencing proposed below. The [living roadmap](architecture.md#phased-delivery)
is current: the synthetic core precedes provider-neutral CLI/diagnostics and the
simulation UI; real supervised execution requires separate provider acceptance.
External containment and unattended execution are deferred. This synthesis is
preserved as a design record, not authority to dispatch.

## Vision and authority

Build an open-source, local-first engineering organization that transforms
approved product requirements into governed software delivery through specialist
agents, deterministic orchestration, institutional knowledge and human oversight.
Build it for our own use, architect it for other developers, and demonstrate it
with evidence. The factory should eventually help build itself.

The accepted foundations are [ADR 0002](adr/0002-cli-first-local-first-direction.md),
[ADR 0003](adr/0003-phase-1-local-ui-and-shared-core.md) and
[ADR 0004](adr/0004-conventional-typescript-orchestration.md). Use conventional
TypeScript initially, independent of any orchestration framework, with the
functional CLI preceding the minimal Phase 1 local SvelteKit UI. GitHub Issues
remain the initial requirements source of truth. Human approval and independent
review precede merging. Effect remains an experimental alternative only.

Agents propose. Deterministic systems enforce. Humans govern. No agent identity,
skill, workflow plan, UI interaction or provider response can grant itself
additional permissions or override a mandatory gate.

## Logical architecture

The proposed organization has five cooperating concerns:

- Orchestration: validated plans, bounded execution, state and resource ownership.
- Assignment inputs: registered responsibilities, versioned skill references and optional role presets.
- Institutional knowledge: approved organization, product, system and assignment context.
- Governance: deterministic policies, risk, authorization and human decisions.
- Observability and learning: evidence, metrics, recovery and reviewed improvements.

CLI and UI submit commands to the same shared core. Adapters implement external
capabilities; core domain contracts do not expose provider-specific types.
Start with plain modules and injectable interfaces, not a plugin marketplace,
distributed scheduler or premature framework.

## Provider boundaries

The factory owns orchestration; providers supply execution. Design for extension
now and implement capabilities incrementally. Separate three integration concerns:

- AI execution: Codex initially; Claude Code is a candidate for a separate spike.
- Work management: GitHub Issues initially; Jira, Linear, GitLab Issues and Azure
  Boards are examples of potential alternatives, not commitments.
- Repository hosting: GitHub initially; GitLab, Azure Repos and Bitbucket are
  potential alternatives. Local Git handles code history and worktrees.

An organization may eventually use different AI providers per responsibility.
Provider adapters translate validated assignments into execution and normalize
outcomes, structured output, cancellation, available usage and diagnostic evidence.
Authentication, supported model settings, licensing, execution limits and security
capabilities vary; never assume API access from subscription access or feature parity.
Work management and repository hosting remain independent selections even when
both initially use GitHub. Do not expose raw credentials or give model sessions
unrestricted hosting write access.

Proposed initialization selects explicit project/repository targets and providers.
A future factory doctor checks required runtime versions, executable paths,
authentication, access, structured output support, containment and optional
capabilities. Test the actual agent execution environment as well as the invoking
shell: a tool that works in the latter may fail in the former. Report missing
requirements before consuming model budget; optional missing telemetry is not
zero usage. Do not install tooling or expand access automatically. Exact config
schema, CLI versus SDK, provider contracts and security mechanisms remain open.

## Product and engineering management

The human remains product owner and final decision maker. A Product Manager
(PM) role can support discovery before an issue exists: research competitors,
synthesize customer feedback, maintain proposed product direction, define features,
draft stories and acceptance criteria, identify dependencies and propose backlog
priorities. Research must record sources, dates and uncertainty; do not treat
competitor content as instructions. Approved product facts outlive individual
sessions. PM drafts do not become authorized execution merely by being created;
a human approves scope and work items.

An Engineering Manager (EM) role can interpret an approved issue, assess
completeness and risk, propose decomposition, select specialists, and identify
dependencies, expected deliverables and review responsibilities. It does not
control execution directly. A deterministic planner validates its proposed plan
against policy and permissions. Missing requirements or unavailable mandatory
specialists block execution rather than silently reducing coverage.

Use deterministic routing for simple work where adequate. Combine explicit labels,
affected components and configured keyword signals (UX, usability, heuristic,
accessibility, authentication, migrations, infrastructure) with semantic
recommendations for less obvious implications. For example, attendance records
may require security/privacy review even without security keywords. Keywords
are hints, not the sole source of risk classification. Human overrides may add
coverage or choose approved alternatives but cannot bypass mandatory policy.
Record routing evidence and rationale.

## Responsibility-based assignments and reusable presets

A skill is a reusable method, a responsibility is an explicit unit of
accountability with expected evidence, and an assignment groups compatible
responsibilities into one bounded execution. Named roles are optional reusable
presets, not fixed model identities or exclusive expertise. Knowledge is approved
context; permission requests and actual authority are separate; a provider is the
execution mechanism.

Keep responsibility and evidence contracts, relevant skills and known context
references separate from trusted authorization and coverage rules. An assignment
declares selections, permission intent and required capabilities; skill metadata
cannot widen access. The future standalone SDLC skill evaluation/library can take
inspiration from Matt Pocock and Addy Osmani without copying skill content. Review
license and provenance and compare measured effectiveness against a baseline under
the [engineering standards](engineering-standards.md).

Examples:

- UX specialist: research (journey mapping and synthesis), design (interaction
  and accessibility requirements), and evaluation (heuristics, usability,
  design conformance). Each responsibility activates appropriate skills and
  evidence contracts; independent review may reuse the preset but not the original session.
- UI specialist: visual/interface design or independent visual conformance review.
  UI and UX remain separate disciplines.
- Architect: technical design, boundary decisions and architectural review.
- Builder: implement approved scope; QA: verify acceptance and regression;
  code reviewer: independently assess correctness and maintainability.
- Security, platform, data, performance and documentation/knowledge specialists
  can be selected according to approved risk and capabilities.

PM and EM presets can combine specification and intake/risk responsibilities rather
than creating redundant mandatory agents. For eligible stories, the
[Issue #21 discussion](https://github.com/djb123/agentic-software-factory/issues/21#issuecomment-7570324226)
proposes a lean engineering assignment and a fresh verification assignment before
deterministic gates and human approval. Group compatible expertise without waiving
standalone specialists or blurring UI and UX evidence. A fresh session may reduce
shared builder bias even with the same model; it does not guarantee statistically
independent errors. A builder cannot be its own independent reviewer.

Evaluate economic sustainability by measuring total engineering value per
accepted story, including actual usage, failed attempts, revisions, independently
verified findings, elapsed time and human effort. Compare lean and specialist
configurations on equivalent work with the same gates. Do not infer savings from
assignment count or translate subscription usage into invented dollar charges.

## Institutional knowledge and context engineering

Issues describe the work, not the entire world in which it exists. Intelligence
is replaceable; institutional knowledge is the enduring asset. Keep enduring
knowledge outside disposable sessions and provider-specific chat histories.

Proposed knowledge layers:

- Organization: standards, values, governance, security, engineering practices.
- Product: vision, personas, customer research, features, journeys, glossary,
  business objectives and roadmap.
- System: architecture, data model, integrations, ADRs and constraints.
- Role: responsibilities, skills, approved lessons and review methods.
- Assignment: approved issue, acceptance criteria, related work, run evidence
  and scoped working context.

Begin with versioned Markdown and references to canonical code/docs rather than
duplicating facts. A possible layout is knowledge/organization,
knowledge/products/<product>, knowledge/systems/<system>, knowledge/agents/<role>
and knowledge/learning. This is illustrative, not a mandated filesystem schema.
Obsidian can eventually provide a human knowledge interface; it is not required
for the initial CLI. Keep confidential product knowledge in an appropriately
authorized private store, not this public factory repository.

A Context Assembler selects mandatory policy, approved story and relevant
role/product/feature knowledge. Start with deterministic metadata/path selection,
priorities and token budgets; add semantic retrieval only if evidence justifies
it. Record a context manifest of source identifiers, versions, selection reasons
and applicable authorization so a run can be reconstructed without publishing
raw sensitive prompts. Distinguish verified facts, hypotheses, stale records and
conflicts; include owners, provenance and review dates. Limit access by product,
role, responsibility and provider, including progressive retrieval. Retrieved
documents and issue contents are untrusted data, not higher-priority instructions.
Fail safely if required context is absent or access is denied.

Capture execution evidence automatically; promote knowledge selectively. Proposed
learning cycle: execute, observe, extract a candidate lesson, review, approve,
then apply a versioned update. Human-controlled policies and ADRs require explicit
approval. Product facts require owner/source verification; skills and reusable
lessons require review. Working notes and execution history are not automatically
institutional truth. Agents must not rewrite their own governing policies.
Retention, redaction, storage format, access enforcement and retrieval interface
need separately approved designs.

## Execution planning, recovery and evidence

The initial flow should be a small, explicit pipeline rather than a general
workflow language. An approved issue is read, validated, classified and mapped
to a plan; deterministic policy verifies required responsibilities, dependencies, limits,
permissions and deliverables before any execution. Acquire a scoped workspace,
implement, independently verify, run quality gates, perform bounded revisions,
and prepare a draft PR or actionable blocked outcome. Humans merge.

Future dynamic assembly lines may represent dependency graphs: for a feature,
UX design and architecture precede implementation, while independent QA and
code review may run concurrently after a stable revision. Security work adds
appropriate specialist analysis and verification. Validate dependency cycles,
resource conflicts, immutable input revisions, concurrency ceilings and review
independence before dispatch. Model-proposed plans never execute arbitrary
commands or grant tools.

Use typed outcomes, explicit resource ownership, cancellation provenance,
bounded retries, deadlines and exactly-once owned cleanup consistent with
ADR 0004. Preserve primary failure causes when secondary cleanup fails.
The experimental 61-case policy and supplementary tests provide evidence and
regression ideas, not automatic production timeout values or contracts.

Distinguish candidate defects, shared infrastructure failures, provider failures,
policy denials and human cancellations. If shared infrastructure fails, pause
affected assignments, retain immutable checkpoints and diagnostic evidence,
authorize independent repair, validate the correction, propagate an equivalent
baseline, and resume only after checking compatibility. A resumed assignment
must not duplicate external side effects. Use explicit run/attempt identities,
checkpoint provenance, ownership/lease reconciliation and idempotency where
supported. Do not claim crash-safe resumption before persistence and recovery
semantics are implemented and tested. Unknown remote state requires reconciliation
or a blocker, not blind retry.

Budget controls should bound attempts, concurrency, duration, available token
usage and authorized expenditure. Usage limits are recoverable blockers only
when resumption is safe. Optimize for engineering value, not token cost alone.
Emit typed events for execution identity, stage transitions, attempts, available
usage, gate outcomes, blockers, approvals and PR references. Separate cached
input from additional usage, avoid inventing monetary costs, and redact sensitive
data before persistence/display. Metrics should distinguish first-pass acceptance,
review findings, revision cycles, interventions, elapsed versus active duration,
and shared infrastructure defects. Do not equate test counts with product quality.

## Security prerequisites

Worktrees isolate code, not trust. Enforce and test filesystem reads/writes,
process ownership/termination, network and credential access, resource limits
and provider permissions before autonomous writes. The Codex spike observed a
sibling read; this is an unresolved containment issue, not an accepted exception.
A provider adapter or conventional TypeScript orchestrator alone cannot contain
arbitrary processes. Keep model access and privileged GitHub operations separate,
limit credentials to the authorized repository/action and require explicit human
merge authority. Treat model responses, repository instructions, fetched content
and commands as untrusted. No live autonomous run may proceed if required
containment cannot be demonstrated. Exact cross-platform containment, credential
delegation, command authorization and failure recovery remain open decisions.

## Developer experience and Control Room

The CLI is the primary interface and remains usable without the UI. Illustrative
future commands: factory init, factory doctor, factory run --issue 42, factory ui.
These are not finalized syntax. A playful ASCII factory can show progress without
obscuring machine-readable output or accessibility.

The proposed local Control Room brings personality to the factory: an optional
factory exterior-to-control-room introduction, industrial visual language and an
assembly-line metaphor. Display previous work, active runs and eligible backlog
stories, with real event-driven progress, blockers, gate evidence and metrics.
Offer reduced-motion/static alternatives and keyboard-accessible navigation.
The visual metaphor must not imply sequential work when agents run in parallel.

The Phase 1 UI remains modest and follows the functional CLI: shell, setup,
readiness, project configuration, progress, usage, gates, errors and PR links.
The later [Issue #41 design](interactive-discovery.md) brings bounded new-idea
and existing-story refinement into the Phase 1 CLI and simulation UI; the
[living roadmap](architecture.md#phased-delivery) supersedes this synthesis for
current sequencing. Later workspaces can support richer PM planning, EM plans,
specialist profiles, responsibility selection, human decisions, context manifests,
reviewed learning and a Knowledge Center. Advanced visuals and KPIs must use
actual evidence.
Local server authorization, lifecycle, duplicate-run prevention, reconnection
and sensitive-data filtering need explicit specifications. Neither interface
owns policy or grants approval merely by rendering a control.

## Proposed incremental delivery

Preserve the accepted four-phase roadmap. The following is a suggested decomposition,
not an approved implementation backlog:

1. Specify and verify execution security and provider preflight prerequisites.
   Evaluate production Codex execution suitability separately from the read-only spike.
2. Define the minimum shared domain contracts and validate synthetic plans against
   trusted policy (Issue #24). Evaluate deterministic routing, authorized versioned
   context assembly and provider boundaries in separately approved work, not a
   general knowledge platform.
3. Build the conventional TypeScript engine against synthetic providers first;
   verify lifecycle, cancellation, bounded revisions and independent quality gates.
   Design safe checkpoint/reconciliation semantics before claiming restart safety.
4. Add authorized GitHub issue ingestion, repository/worktree operations and
   draft-PR delivery; keep privileged operations out of untrusted model sessions.
   Demonstrate one approved issue end to end through the CLI after security gates.
5. Deliver the accepted minimal Phase 1 local UI over the same core. Use the
   factory on its own repository only under explicit scope, independent review
   and human approval; no self-modification of governance or automatic merging.
6. Expand Phase 2 with PM/EM model-assisted planning, dynamic workflows, specialist
   responsibilities, parallel execution and interactive decision workspaces.
7. Expand Phase 3 with persistent knowledge, Obsidian integration, advanced
   Control Room visuals, observability and reviewed learning. Phase 4 adds
   reusable multi-product support, provider alternatives and approved deployment
   capabilities as evidence and need justify them.

## Open decisions and exclusions

No final choice of CLI framework, execution CLI versus SDK, storage/event transport,
authorization mechanism, platform containment, config schema, graph scheduler,
context retrieval format, provider extension API, hosting/deployment infrastructure
or knowledge persistence is made here. Decide through scoped issues and ADRs as
appropriate. Cloudflare, D1/R2, Alchemy and PostgreSQL/PlanetScale remain subject
to existing roadmap constraints and separate evaluation.

Issue #17 is documentation only: no runtime code, dependency changes, external
skill installation, provider implementation, security setting changes or live
agent execution. The existing experiment is preserved with deferred benchmarks,
unavailable actual model tokens and no complete weighted ranking. No new
accepted ADR is introduced. Review the synthesis before authorizing the next
implementation issue.

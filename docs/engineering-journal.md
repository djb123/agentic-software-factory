# Engineering journal

Record milestones, observations, experiments and lessons learned. Distinguish
observed results from proposed work. Add dated entries with issue links and
follow-up needs; never include credentials or sensitive execution artifacts.

## 2026-11-28 — Bootstrap foundation (Issue #1)

Source: [approved bootstrap specification](https://github.com/djb123/agentic-software-factory/issues/1).

### Milestone

Established the repository documentation, strict TypeScript environment, npm
lockfile, Vitest smoke test, ESLint/Prettier quality gates and pull-request CI.
This is the foundation of Phase 1; the functional issue-to-PR factory remains
future work. No orchestration, integrations or product features are implemented.

### Observations and decisions

- **Initial execution-boundary observation:** an interactive Codex session searched
  outside the repository while discovering agent instruction files. Agent
  instructions are guidance, not filesystem enforcement. Future execution must
  enforce and test appropriate filesystem boundaries.
- Worktrees isolate code changes but do not provide a security sandbox. Filesystem,
  process, credential and network access need their own enforceable boundaries.
- Node.js 24 LTS is the development and CI baseline. The bootstrap host had Node.js
  26; validation uses a repository-local cached Node.js 24 runtime without changing
  globally installed tooling.
- The current TypeScript release exceeds the ESLint adapter's supported peer
  range. Use a compatible TypeScript release range and record exact versions in
  the npm lockfile; latest releases do not automatically form a compatible toolchain.
- Keep toolchain validation minimal. A source import smoke test is sufficient for
  this bootstrap and makes no claims about future factory behavior.
- Document selected future technologies separately from undecided candidates.
  Neither group justifies installing out-of-scope integrations in this issue.

### Follow-up

Independent review and human merge approval remain required. Verify hosted CI
results on the implementation PR and configure repository branch rules as needed.
Future issues must specify programmatic execution, sandbox enforcement tests,
bounded revisions and observability before those capabilities are introduced.

## 2026-11-28 — Initial delivery retrospective (recorded December 3, Issue #3)

Sources: [merged PR #2](https://github.com/djb123/agentic-software-factory/pull/2)
and the [approved follow-up specification](https://github.com/djb123/agentic-software-factory/issues/3).

### Delivery and evidence

The initial bootstrap completed on November 28, 2026 in the maintainer's local
time (the merge timestamp is November 29 at 04:20 UTC). The human–ChatGPT–Codex
workflow successfully moved from an approved specification to implementation,
independent review and human-approved delivery. Issue #3 records that all 14
bootstrap acceptance criteria were met and hosted CI evidence was independently
verified. PR #2 links the successful
[quality run](https://github.com/djb123/agentic-software-factory/actions/runs/46223428665).
Local validation and a builder's report were supporting evidence, not substitutes
for independent verification of the hosted checks.

Dependency compatibility mattered more than selecting every latest release:
TypeScript 6.0 satisfied the lint adapter's supported range while TypeScript 7 did
not. The host's Node.js 26 required a repository-local Node.js 24 runtime; npm 11
and the committed lockfile provided reproducible installation without global
tooling changes. The optional macOS `fsevents` install-script policy warning was
nonblocking; actual quality gates passed.

### Four independent review findings and response

1. Bootstrap-specific agent restrictions would become obsolete. Keep enduring
   scope and security policies, and allow future capabilities only through an
   explicitly approved issue.
2. Mutable Action tags weaken reproducibility. Pin verified full commit SHAs,
   retain readable release comments and document maintenance.
3. Runtime engines were advisory. Evaluate explicit enforcement; Issue #3 selects
   npm strict engines for installation, preserving Node.js 24 LTS and npm 11.
4. Branch protection availability and single-maintainer approval constraints were
   unresolved. Read-only APIs reject both branch protection and rulesets under
   the current private-repository plan. Document recommended controls and a manual
   review/CI/human-merge process without changing remote settings.

### Lessons for future factory orchestration

Keep approved scope, builder evidence, independent review and human approval
distinct. Verify hosted results for the exact revision being merged. Treat runtime
selection and dependency compatibility as reproducibility requirements. Check
platform capability and single-maintainer constraints before promising automated
governance. Instructions and worktrees cannot enforce security boundaries;
autonomous execution needs separately approved enforcement and rejection tests.
These lessons do not authorize orchestration, programmatic execution or Issue #4.

## 2026-12-03 — Programmatic Codex execution spike (Issue #4)

Source: [approved Issue #4](https://github.com/djb123/agentic-software-factory/issues/4).
Detailed evidence: [spike report](codex-execution-spike.md).

### Measured results

- Started with a clean working tree; fetched main matched origin at `6654c41`.
  Used the dedicated `feat/4-codex-execution-spike` branch.
- Reused repository-local Node.js 24.22.3, npm 11.20.0 and the existing Codex CLI
  0.172.0. `codex login status` confirmed ChatGPT authentication. No global tooling,
  remote settings or authentication method was changed.
- One explicit adapter live run succeeded in **11,058 ms**, exit 0, with independently
  validated synthetic metadata. Usage: **53,953 input**, **35,584 cached input** and
  **170 output** tokens. Thread identity was available but is omitted from committed
  documentation. Temporary artifacts were removed; raw traces were not saved.
- `npm ci --cache .cache/npm` succeeded; npm reported zero vulnerabilities and the
  existing optional `fsevents` install-script policy warning. `npm run check`
  passed type checking, lint, formatting, **45 tests across four files**, and build.
- A model-free macOS sandbox experiment allowed a synthetic sibling read outside
  the selected workspace and denied writes both inside and outside it. All fixtures
  remained inside this repository and were removed. This does not prove restricted
  reads of personal files, network isolation or Linux sandbox behavior.

### Decisions and lessons

Use conventional async/await and Node.js child processes for this baseline, with
Ajv 8 for independent draft-07 validation. The
[proposed ADR](adr/0001-codex-spike-validation.md) documents the dependency rationale
before installation. CLI/SDK and orchestration selection remain open; Effect and
the SDK were not installed.

Pipe prompts through stdin; bound JSONL records, total output, response size,
retained events and execution time. Treat generated text as untrusted even after
schema validation. Require a completed turn and a separately validated response;
zero process exit alone is insufficient. Preserve missing usage as missing.

Deterministic processes exposed the distinction between per-record and total
output limits: the original flood fixture hit the former, so it was corrected to
emit valid records for the latter. A later lint finding caught an unused initial
assignment and was corrected. Failing checks were retained and rerun, not bypassed.
Process tests exercise escalation against SIGTERM-resistant descendants and
cleanup even after a successful root exit. POSIX groups do not contain processes
that escape into another session; Windows is explicitly unsupported by this spike.

CLI help matters: this version's sandbox helper required the named `:read-only`
permission profile, whereas older examples used a platform subcommand. Initial
helper syntax attempts ran no boundary test; the supported command produced the
recorded evidence. Read-only mode is insufficient to establish repository read
containment. Stronger external filesystem, process and resource boundaries remain
a prerequisite for unattended execution with sensitive data accessible.

### Delivery follow-up

Final automated results and hosted CI are recorded in
[implementation PR #6](https://github.com/djb123/agentic-software-factory/pull/6).
The live test verifies this CLI/account combination only; subscription accounting,
remaining quota and monetary cost were not established. Independent review and
human merge approval remain required. No production integration decision or
autonomous factory capability follows from this spike.

## 2026-12-03 — PR #6 independent review revisions (Issue #4)

Source: user-provided independent review of
[PR #6](https://github.com/djb123/agentic-software-factory/pull/6).

- **Finding A:** recheck cancellation after asynchronous artifact preparation and
  return from the runner before spawn for an already-aborted signal. Both new
  deterministic regressions failed against the original implementation, which
  attempted to spawn. They now assert zero launch calls, cancellation status and
  artifact/listener cleanup without allowing any executable to launch.
- **Finding B:** load the expected synthetic fixture independently and compare its
  exact values after schema validation. A mismatch returns a sanitized
  `fixture_mismatch` failure and causes a nonzero demo exit. Pure tests cover each
  incorrect string field, exact matches, property-order independence and preservation
  of an existing failed execution. Schema validity alone is not task correctness.
- **Advisory C:** distinguish an accepted termination signal and root stdio closure
  from independently confirming descendant exit. Existing simulated-process tests
  separately probe known PIDs. Additional runtime group polling was evaluated but
  deferred: it would still have zombie, identifier-reuse and escaped-process limits.
  Keep the bounded signaling mechanism and state its limits explicitly.
- **Advisory D:** replace replacement-character decoding with Node's fatal streaming
  UTF-8 decoder. Reject malformed/truncated byte sequences as `invalid_events`;
  preserve valid multibyte splits, intentionally encoded U+FFFD and previous BOM
  handling. Focused parser and adapter/cleanup regressions cover the change.

Reused Node.js 24.22.3 and npm 11.20.0. Locked installation succeeded with zero
reported vulnerabilities and the existing optional `fsevents` script-policy warning.
All quality gates passed, including **60 tests in six files** and the build. The
initial new parameterized UTF-8 test had a tuple-typing error; it was corrected
before the passing full run. No dependencies, global tooling, execution permissions
or remote settings changed. No further live Codex call was made: retain the earlier
measured live run as historical evidence, without claiming it tested the new semantic
comparison. The PR records hosted CI for the revised head. Independent re-review
and human merge approval remain required; the builder does not merge.

## 2026-12-03 — Public release readiness (Issue #7)

Source: [approved Issue #7](https://github.com/djb123/agentic-software-factory/issues/7)
and the human maintainer's explicit risk acceptance in the implementation session.
Detailed evidence: [release review](public-release-readiness.md) and
[dependency licensing review](dependency-licensing.md).

### Read-only audit and privacy escalation

The checkout began clean; fetched `main` and `origin/main` matched `1324a4a`.
Created `feat/7-public-release-readiness` before implementation. The restricted
shell could not run its Git shim or read GitHub CLI configuration; approved
elevated commands used the existing local tools and authentication without
searching for credentials or changing globally installed tooling.

The initial identity check flagged non-noreply author/committer email metadata
and work stopped before documentation edits. A requested sanitized follow-up
found **one distinct consumer-provider address** in 22 of 26 then-available local
commits, including reflogs, and no occurrence in 60 committed file blobs or commit
messages. Available GitHub linkage associated it with the repository owner;
GitHub commit metadata was unavailable for 17 local/checkpoint commits, limiting
independent attribution. No address value was printed in the finding or committed.

The human maintainer confirmed that this address is associated with their
professional identity and **explicitly accepted its public disclosure in existing
historical commit metadata**. That finding is resolved by narrow human risk
acceptance, not removal or proof that the data is anonymous. No other privacy or
security requirement was waived. History, identities and historical CI records
were preserved; publication still requires separate approval.

The resumed audit covered 33 tracked files, all 28 local commit objects and their
60 distinct file blobs, local/remote-tracking/checkpoint refs and reflogs. The
remote listed only `main` and no tags. Paginated APIs covered four issues and
three PRs; comment, review and inline-comment endpoints returned zero entries.
All nine historical Actions log archives were downloadable and scanned. Artifact
inventory returned zero entries. Standard hosted-runner paths explained all CI
home-directory matches. No additional credential, sensitive execution-data or
proprietary-code finding was identified in the reviewed surfaces.

Custom credential/private-key/URL patterns, entropy checks for secret assignments,
identity/path checks and targeted content/provenance review provided bounded
evidence, not exhaustive secret detection or upstream IP verification. Deleted or
expired resources, inaccessible refs, external attachments and personal/account
storage remain unverified. No credential validity test or live Codex call was
made. The [release report](public-release-readiness.md) records the full limits.
Local checkpoint counts changed between turns, explaining the expanded commit
inventory without any new distinct email finding.

### Decisions and implementation

Added the canonical Apache 2.0 license after human approval, synchronized root
manifest/lockfile metadata and retained `private: true`. All 162 dependency
entries declare licenses; the runtime closure is MIT/BSD-3-Clause, while tooling
also includes Apache, ISC, Blue Oak and MPL packages. Documented notices and
MPL-covered-source obligations for future distributions, including embedded tool
notices and platform-package verification limits. No dependency or reference
implementation code/skill was added.

The [accepted ADR](adr/0002-cli-first-local-first-direction.md) records CLI-first,
local-first, developer-owned authentication, product independence, shared
TypeScript policy, deterministic orchestration, human merge authority and explicit
execution boundaries. Effect, CLI/SDK, CLI framework and production execution
architecture remain open. Updated the README, architecture and engineering
standards, preserving earlier experimental failures and review history. Added a
security policy and proposed launch checklist; no remote settings were applied.

CI adds manual dispatch and disables checkout credential persistence while
retaining Action SHAs, read-only permissions, timeout and every existing gate.
Manual dispatch cannot be exercised until this workflow is on the default branch;
the PR event remains the pre-merge validation path. Historical PR #6's pending-CI
text was preserved despite later successful runs visible during this audit.

### Validation and delivery

Used the existing repository-local Node.js **24.22.3** with npm **11.20.0**.
`npm ci --cache .cache/npm` installed 136 packages and audited 137, reporting zero
vulnerabilities and the existing optional `fsevents` install-script policy warning.
No script policy or global tooling was changed. `npm run check` passed type
checking, lint with zero warnings, formatting, **60 tests across six files** and
the TypeScript build. `git diff --check` passed.

Additional checks confirmed byte-for-byte equality with Apache's canonical license,
matching root SPDX metadata, `private: true`, an unchanged dependency graph,
exactly the two authorized workflow edits and 61 valid relative documentation
links. Source and tests were unchanged; no extra model call was needed.

Delivery: [draft implementation PR #8](https://github.com/djb123/agentic-software-factory/pull/8)
targets `main` from the dedicated issue branch and includes the acceptance checklist,
sanitized audit, licensing findings, decisions and validation evidence.
Hosted `quality` passed for implementation commit `366bb5c` in
[run 47247423539](https://github.com/djb123/agentic-software-factory/actions/runs/47247423539).
That run precedes the documentation-only delivery links and this evidence entry;
it is not a substitute for checking the final PR head.
The implementation PR records hosted CI for the exact final PR commit separately;
a local pass or the README's default-branch badge is not hosted validation of this
branch. Manual dispatch remains untested until the default-branch prerequisite is
satisfied. No historical CI record was edited to update an earlier pending status.
Independent review, explicit human merge approval and separate publication approval
remain outstanding. The known execution-containment limitations remain in force.

## 2026-12-04 — Post-launch documentation and roadmap retrospective (Issue #9)

Source: [human-approved Issue #9](https://github.com/djb123/agentic-software-factory/issues/9).
Current evidence: [post-launch verification](post-launch-verification.md).

### Launch and governance

The repository has successfully launched as public source. The checkout began
clean; fetched `main` and `origin/main` matched
`fe140100a6788597913045a1c8a1ddec307f2ca6`. Created the dedicated
`docs/9-post-launch-roadmap-alignment` branch. The npm package remains unpublished
with `private: true`; public GitHub visibility does not authorize npm distribution.

Read-only APIs confirmed the active default-branch **Protect main** ruleset,
required PRs, zero required approving reviews, resolved review threads, up-to-date
branches and the required GitHub Actions `quality` check (App ID `15368`), blocked
force pushes/deletion and no bypass actors. Confirmed dependency graph, Dependabot
alerts and security updates, secret scanning, push protection, private reporting
and configured CodeQL. Grouped security updates remain maintainer-reported: the
available responses expose no grouping field and the security-configuration API
returned 404. This is an evidence limitation, not proof of a misconfiguration.
No settings were changed or sensitive findings fetched.

The manually dispatched [Quality run 47276043251](https://github.com/djb123/agentic-software-factory/actions/runs/47276043251)
succeeded on the main SHA above, with check identity `quality` matching the
ruleset. Separately, [CodeQL run 47275658555](https://github.com/djb123/agentic-software-factory/actions/runs/47275658555)
succeeded for JavaScript/TypeScript and Actions; its configuration-adjustment job
was skipped. These are verified launch results, not CI evidence for this issue's
final PR head. No new manual dispatch or live Codex execution was needed.

### Architecture and skills

[ADR 0003](adr/0003-phase-1-local-ui-and-shared-core.md) extends the preserved
ADR 0002: functional CLI first, minimal local SvelteKit / Svelte 5 UI later in
Phase 1, with full CLI usability retained. Shared TypeScript policy, configuration,
validation and orchestration plus typed execution events must be designed during
core development. This avoids postponing interface boundaries until a UI requires
an orchestration rewrite. Local server lifecycle, authorization, sensitive data
and duplicate execution remain explicit future specification requirements.

Phase 2 introduces interactive skill workspaces for specification and human
decisions; Phase 3 adds knowledge, advanced visualization, metrics, token/cost
analytics and multi-project monitoring; Phase 4 adds reusable product templates,
configurable standards, approved deployments and packaging evaluation. The README
and architecture use the same four phases. These are approved directions, not
implemented capabilities or permission to begin runtime work.

Agents own responsibilities, skills supply methods, orchestration controls policy
and state, and tools provide authorized capabilities. The Phase 1 skill evaluation
milestone will compare relevant candidates against a baseline using acceptance
results, independent findings, revisions, interventions, token usage, duration and
unexpected behavior. Licensing, provenance, instructions, scripts, permissions,
compatibility, maintenance and security must precede adoption. A small curated
collection needs evidence; broad installation does not establish usefulness.
No external skill was installed or evaluated here.

### Lessons and unresolved decisions

The human-directed release process separated a concrete privacy finding from the
decision to accept its narrowly defined disclosure. Preserve the December 3 audit
and historical identity acceptance unchanged rather than reinterpreting them as
anonymity, a general security waiver or proof of every launch control. The new
dated verification makes changed circumstances clear while retaining earlier
private-plan failures, review findings and execution experiments as history.

Passing CI and enabled repository protections improve delivery governance but
cannot distinguish humans and agents sharing credentials or contain agent
execution. Independent review by ChatGPT and explicit human merge approval remain
mandatory. Worktrees and instructions do not enforce filesystem containment;
the sibling-read observation, escaped-process, credential, network and resource
limitations remain. Enforceable execution boundaries must precede autonomy.

Effect remains undecided pending a separately approved comparison with conventional
TypeScript. CLI/SDK, CLI framework, production execution architecture, event
transport and persistence also remain open. No runtime, dependency, workflow or
remote setting changes are authorized by this documentation alignment.

### Validation and delivery preparation

Used repository-local Node.js **24.22.3** and npm **11.19.1**, verified the official
runtime archive's SHA-256 and left global tooling unchanged. The restricted shell
could not use its Git shim, read existing GitHub CLI configuration or load macOS
OpenSSL configuration; approved elevated commands used existing tools/authentication
and the local runtime without searching for credentials or personal files.

`npm ci --cache .cache/npm` installed 136 packages and audited 137 with zero reported
vulnerabilities; npm retained the optional `fsevents` install-script policy warning.
`npm run check` passed type checking, lint with zero warnings, formatting, **60 tests
across six files** and the TypeScript build. `git diff --check` passed. Relative
documentation links and heading anchors were checked, including the new ADR and
verification report. Historical release audit content, earlier ADRs and journal
entries were preserved; only Markdown files changed. Source, tests, manifests,
lockfile, dependencies, workflow and other configuration remain unchanged.

The delivery PR evaluates all 16 acceptance criteria individually and records
hosted checks for the exact final head. Independent review by ChatGPT and explicit
human merge approval remain outstanding; the builder stops after PR delivery.

Delivery: [draft PR #10](https://github.com/djb123/agentic-software-factory/pull/10)
targets `main` from `docs/9-post-launch-roadmap-alignment`. It includes the
individual acceptance checklist, configuration verification and limitations,
architectural rationale, scope confirmation and final-head hosted check evidence.
No merge, settings change or further live execution experiment was performed.

## 2026-12-06 — Effect bake-off common foundation (Issue #11, Assignment 1)

Source: [approved Issue #11](https://github.com/djb123/agentic-software-factory/issues/11)
and the human-approved separate foundation/candidate/comparison assignment sequence.
Detailed specification and reproduction:
[experimental foundation](../experiments/effect-bakeoff/README.md).

### Preparation and verified dependency

The checkout began clean on `main`; fetched local/remote main matched
`5d227bb969af72deb5a19202cfbd5315c4ef2d5a`.
Created `spike/11-effect-bakeoff-foundation` before changes. Read the full approved
issue, repository standards, Codex adapter/tests, living architecture, existing
journal and ADRs. Restricted commands could not use the Git shim, read existing
GitHub CLI configuration or launch npm's subprocesses; approved elevated commands
used existing tools/authentication without credential searches or tooling changes.
The existing repository-local Node **24.22.3** and npm **11.19.1** replaced the
default Node 26 for validation. Command-local `OPENSSL_CONF=/dev/null` avoided the
restricted shell's macOS configuration read; no global configuration changed.

Verified exact **Effect 4.2.1** against npm metadata, the non-prerelease official
release, explicit v4 documentation and pinned upstream source. The release tag
and verified SLSA provenance agree on commit
`97bb35b0d030a3423dd7ddb3517adfe7a1e4592b`; independently checked tarball SHA-512.
V4 docs require TypeScript >=5.9 and Node >=18; native ESM/NodeNext probes passed
under strict TypeScript **6.0.3** and Node 24 before installation. The initial
probe incorrectly used the obsolete `ServiceMap` name; inspecting pinned v4 source
and correcting it to stable `Context.Service` resolved the probe without changing
toolchain or dependency version. The installed dependency smoke test preserves
the correct stable API checks. Unversioned docs identify themselves as v3.

Installed exact `effect@4.2.1` as an experimental development dependency only.
It has no runtime/peer/optional dependencies; the lockfile adds exactly one package
to the existing 162-entry dependency graph. MIT and distributed third-party
notices were inspected and documented. Registry metadata reports 79,001,483
unpacked bytes; no-transitive-dependencies is not a claim of low total overhead.
Registry auditing verified **137 signatures and 51 attestations**.

### Common design and scope

Defined framework-independent synthetic issue, role-specific response, service,
validation, event, usage, failure, resource, revision/escalation and terminal
contracts. Shared code contains constants, fixed boundary validators, reporting,
scripted fixtures and test utilities, with no workflow orchestration. Experimental
files receive type/lint/format/test checks outside production-oriented build input.

Froze experimental defaults: two concurrent reviewers, three attempts including
initial, two revisions after initial, 100 ms agent attempts, 50 ms acquisition/gate
attempts, 1,000 ms overall deadline, independent 50 ms cleanup grace and 10/20 ms
retry delays. Documented monotonic measurement, boundary/race precedence, task-level
review failure and sibling cancellation, nonretryable cancellation, exactly-once
release attempts, cleanup failure preserving primary outcome and no delivery
after terminal failure. These are synthetic defaults, not production policy.

Fixtures expose controlled values/failures/invalid output/throws, delays, explicit
barriers, cancellation, gate findings, resource failures and known/unavailable
usage. Instrumentation records invocation/settlement, concurrency, ownership,
cancellation, gate results and event identity. The reusable suite defines all 16
mandatory scenario IDs with additional boundary variants. Independent component
and oracle tests reject missing execution evidence and escaped exceptions.
**Neither candidate exists and no candidate behavioral scenario is counted as
passed.** Candidate directories contain only pending-assignment documentation.

Excluded a new synthetic subprocess from the common workload to keep orchestration
separate from a second process adapter and avoid platform timing noise. Existing
Codex process tests remain the separate baseline; documented observable termination
requirements for any later approved integration. AbortSignal/fiber interruption
does not independently terminate an OS process. Existing escaped-process,
filesystem, credential, network, quota and platform limitations remain unchanged.

Defined 1–5 anchors for every approved weighted category, independent mandatory
gates, consistent source/test/dependency accounting, 10 warm-ups then 100 samples
across five runtime blocks and separate fresh-process import/RSS measurements.
Missing measurements remain unavailable; actual implementation-agent metrics are
separate from synthetic workflow usage. No scores, fabricated benchmark data,
comparative recommendation or technology-adoption ADR were created.

The handoff requires fresh separate candidate sessions from the exact same
independently reviewed foundation SHA, equivalent instructions/settings where
available, no sibling inspection and frozen shared requirements. Worktrees provide
code isolation only. Later corrections require explicit review, consistent
application to both and recorded fairness impact. Comparative integration and a
proposed ADR belong to the later review assignment.

### Validation and remaining work

`npm ci --cache .cache/npm` installed 137 packages and audited 138. It retained
the existing optional `fsevents` script-policy warning. npm audit reports one low
severity finding in pre-existing tooling `minimatch@11.0.9`
([GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w)); no unrelated
dependency fix, script approval or policy weakening was applied. Audit is not
clean; this limitation requires separate dependency maintenance.

`npm run check` passed strict typechecking, zero-warning lint, formatting,
**82 tests across eight files** (60 existing plus 22 foundation/dependency tests)
and the TypeScript build. The build project file list excludes experiments and
Effect. Existing Codex adapter source and tests remain byte-for-byte unchanged;
candidate implementations are absent. Documentation links and `git diff --check`
were also validated. The delivery PR records hosted CI for its exact final head;
local validation is not substituted for hosted evidence.

Independent foundation review and explicit human approval remain required before
either candidate begins. All candidate workflow acceptance, comparative metrics,
weighted scoring, comparative report, proposed ADR and final architecture decision
remain pending. No live experimental model call, external repository modification,
settings change, production Effect adoption, merge or candidate implementation was
performed. Issue #11 remains open; this delivery uses `Part of #11`.

## 2026-12-06 — Independent foundation review corrections (PR #12)

Source: the human-provided independent review of
[foundation PR #12](https://github.com/djb123/agentic-software-factory/pull/12),
covering Findings A–C. The existing branch started clean and synchronized with its
remote at `1aebefe07cffeb294f7210de36fc74f9a9be1d55`; no incoming commits or user
changes needed reconciliation. These corrections do not approve or freeze the
foundation. Independent re-review and explicit human approval remain outstanding.

### Finding A — Concurrency in every revision

Replaced the harness's single review barrier with revision-keyed barriers. Every
cycle must independently admit both reviewers before its barrier opens; retries
within that cycle reuse the opened barrier. The oracle now checks actual service
interval overlap for each revision, using causal ordinals so sequential calls at
the same virtual timestamp cannot masquerade as concurrency. It preserves either
reviewer's legitimate arrival/completion order and task-level transient retries.

The focused regression demonstrates the original gap: revision 0 really overlaps,
the global peak remains two, but revision 1's sequential reviews are rejected.
Other probes verify separately controlled barriers across revisions 0–2 and a
reviewer's retry while its sibling remains active. No workflow runner is used.

### Finding B — Independent behavioral evidence

Added a framework-neutral fixture trace wrapping the injected services and
validators. It records real invocation/settlement, stage/revision/attempt,
request identity, abort delivery, results/usage and actual emission time/order.
The oracle correlates candidate events to these records instead of accepting
event-only claims about validation, gates, operation completion or timing.

Assertions now enforce per-operation effective deadlines, exact uninterrupted
10/20 ms retry gaps, acquisition/gate retry budgets and actual per-revision gate
counts. Actual validations/results must precede consumers; inputs and revision
feedback must match validated findings/check failures. Terminal failure witnesses
and stopping emissions prohibit new services except owned cleanup. Cleanup is
bounded from primary stop and waits for all started services. A terminal review
task failure must cancel its active sibling at the same virtual time.

Expanded common scenarios cover acquisition/gate retry recovery and exhaustion,
execution/backoff cancellation, 49/50/51 ms boundaries, gate exceptions and retry
counters across revisions, all agent-role deadlines and review exhaustion. At an
exact acquisition deadline tie, progress is always prohibited; independent actual
ownership determines whether cleanup is required. An already-started acquisition
may report a late ownership transfer after stopping, requiring release; this does
not authorize a new acquisition. Both behaviors follow the existing ownership
and deadline policy rather than selecting a new policy.

Focused oracle probes reject late or early timeout evidence, delayed cleanup,
incorrect retries/fourth attempts, fake validation, missing/extra/misidentified
gate calls, out-of-order gate execution, delayed sibling cancellation, mismatched
event identity/status/time/settlement and post-stop service invocation. The
[testing guide](../experiments/effect-bakeoff/testing.md) maps every frozen policy
invariant to its evidence/assertions and explains remaining candidate integration
limits. These probes exercise fragments and fixtures, not a fake passing candidate.

### Finding C — Strict structured validation

Require finding severity to be a primitive string in the permitted set. Require
an own element at every index of issue/specification criteria and reviewer
findings arrays before element validation. Regressions cover boxed/coercing values,
non-string severities, sparse arrays and inherited-index holes, while retaining
all valid fixtures and dense empty reviewer findings. Sparse negative fixtures
are constructed without sparse literals so the existing lint rule stays enabled.

### Validation, scope and remaining limits

Used the existing repository-local Node **24.22.3**, npm **11.19.1** and strict
TypeScript **6.0.3**. `npm ci --cache .cache/npm` passed, installing 137 packages
and auditing 138. The pre-existing low-severity `minimatch@11.0.9` advisory and
optional `fsevents` script-policy warning remain documented; no dependency upgrade,
override or script approval was applied. Initial local validation caught an
erasable-syntax parameter property and sparse regression literals; both were
corrected without changing compiler/lint policy.

`npm run check` passed strict typechecking, zero-warning lint, formatting,
**130 tests across ten files** (60 existing plus 70 foundation/dependency tests)
and the source-only build. The production build file list excludes experiments
and Effect. Whitespace, relative documentation links and the reviewed diff were
checked. The PR records hosted Quality and CodeQL evidence for the exact revised
head; earlier-head hosted results are historical, not evidence for these changes.

Public workflow contracts, execution policy/values, scoring anchors, dependency
manifests/lockfile, production source, existing tests and quality/security gates
remain unchanged. Both candidate directories still contain documentation only;
all **61 common case definitions covering 16 mandatory scenario IDs** remain
pending integration against each real candidate. Fragment-level oracle tests do
not prove full-workflow correctness or external containment. The accepted
subprocess exclusion and existing security limitations remain in force. No merge,
issue closure, foundation freeze, candidate implementation or production adoption
occurred. Stop for independent re-review and explicit human approval.

## 2026-12-07 — Assignment 2F: shared foundation coordination correction

Source: the human-approved correction assignment for
[Issue #11](https://github.com/djb123/agentic-software-factory/issues/11), under
the frozen-foundation correction protocol. Verified the original checkout was
clean on `main`, with local HEAD and remote `main` both at approved foundation
`5ac0b5b9d8faa75dd42220e202c882c0d62e831e`, then created
`fix/11-shared-driver-coordination`. Neither sibling worktree, candidate branch,
implementation nor diagnostic source was inspected. Both incomplete local
candidates reportedly passed 56/61 first-trial cases with five identical failures;
preserve those reported results and all candidate-specific defects.

Independently reproduced the shared-driver coordination gap using service
fragments, not a substitute workflow candidate. Extracting the original loop
unchanged exposed premature advancement to a 100 ms sentinel before later review
barriers opened, a missed gate cancellation before its 49 ms response, and a gate
backoff reaching 10 ms before intended cancellation. Before correction, 8/15
probes failed: six behavioral coordination probes plus two tighter diagnostic
and checkpoint-budget assertions. Seven timer/boundary probes already passed.

The corrected driver drains and rechecks until observable fixture state is stable
before advancing virtual time. All drains and advances share a 200-checkpoint
budget; stable stalls without a timer or human checkpoint fail explicitly. Timed
human cancellation still happens synchronously before due Promise continuations.
No framework-specific hook, elapsed-time delay, policy change or new dependency
was introduced. The [correction record](../experiments/effect-bakeoff/foundation-correction.md)
documents root cause, reproduction, changed-file manifest, commit identity handoff,
fairness and remaining verification limits.

Used repository-local Node 24.22.3/npm 11.19.1. `npm ci --cache .cache/npm` passed
(137 packages installed, 138 audited), retaining the pre-existing low-severity
advisory and optional `fsevents` install-script policy warning. `npm run check`
passed type checking, zero-warning lint, formatting, **148 tests across 11 files**
(130 existing plus 18 driver regressions) and the source-only build. The delivery
PR records the exact final correction SHA, whitespace/scope verification and
hosted Quality/CodeQL results for that head. Local passes are not hosted evidence.

All 61 case definitions/expected outcomes, shared public contracts, existing
behavioral assertions, retry/revision/deadline policies, scoring, dependency
versions, production source, existing adapter tests and quality gates are preserved.
Actual candidate reruns remain pending. Independent review and human approval must
choose the corrected baseline and equivalent follow-up conditions, including
whether both builders' diagnostic exposure requires restarting. No merge, issue
closure, candidate resumption, scoring or technology adoption occurred.

## 2026-12-07 — Assignment 3 comparative verification stopped for review

Collected the exact frozen A and B candidate directories on
`experiment/11-comparative-evaluation` from approved corrected foundation
`a02166352da036d1b0c9bf0f2d60e917b84d2dc0`, after verifying a clean original main.
Both collected directory trees match their submitted commits. Locked installation
and the initial full check passed: 311 tests, two deferred performance tests
skipped. Existing dependency advisory and optional install-script warning remain.

The framework-neutral supplementary reviewer suite passed 10/10 for A and 6/10
for B. Four variants expose one major root cause: unsolicited agent cancellation
is attributed to a human by B despite a live human signal and no originating stop.
Cleanup and quiescence checks passed. Deadline/failure races, successful response
with terminal sibling failure, thrown input validation and independent overlapping
runs passed for both. Input-validation exception stage and exact unsolicited
cancellation fallback code need independent policy interpretation; false human
attribution is the demonstrated problem.

Preserved failing assertions and stopped without correcting either candidate or
issuing the conditional adoption ADR. The [comparative report](../experiments/effect-bakeoff/reviewer/REPORT.md)
records reproduction, source attribution/counts, original shared-driver recovery,
local correction histories, interventions, rubric limits and concise lessons.
Performance/import/RSS measurements are deferred by explicit human refinement;
actual implementation tokens and incomplete weighted total remain unavailable.
Independent implementation and review, frozen shared cases, checkpoint preservation
and equivalent recovery helped isolate evidence; common passes still missed a
boundary defect. Preserve targeted findings and proportional lessons instead of
expanding scope. No merge, issue closure or production adoption is authorized.

## 2026-12-07 — R1 correction and proposed selective Effect decision

Independent review confirmed R1 in PR #16 at preserved comparison commit
`b40956dadea57e9eaf10c403308d7497bddbfa74`. The maintainer authorized one narrow
Candidate B correction on the comparison branch. An unsolicited agent cancellation
now retains any existing checkpoint outcome or becomes a fixed, actionable,
sanitized nonretryable `unexpected_exception` associated with its agent role.
Existing terminal arbitration and lifecycle mechanisms remain unchanged.

The unchanged supplementary suite passed 20/20, followed by `npm run check`:
331 passing tests and two intentionally skipped performance tests, with strict
checking, lint, formatting and build passing. Both frozen common suites and the
existing human/sibling cancellation, operation/overall deadline, first-latched
outcome and cleanup cases pass. PR #16 records final-head hosted results.

Count this as one additional substantive post-submission B correction cycle and
one human implementation intervention specifying the classification, separately
from shared-driver recovery and Git tooling support. Original submissions/branches,
failed comparison, R1 reproduction and earlier local correction histories remain
preserved. Only B's cancellation branch changes; Candidate A, shared contracts,
policy, fixtures and every original/supplementary assertion are unchanged.

Completed the [comparative report](../experiments/effect-bakeoff/reviewer/REPORT.md)
and [then-proposed ADR 0004](https://github.com/djb123/agentic-software-factory/blob/6d47903330907c0a4bd598ffc5227f4e5b97581e/docs/adr/0004-selective-effect-orchestration.md), recommending
selective internal Effect where concurrency/resource mechanisms provide concrete
value, with conventional public and external boundaries and replaceable orchestration.
The recommendation reflects architectural suitability and explicit human preference,
not superior first-review reliability, performance or a complete weighted score.
Benchmarks/import/RSS remain deferred; actual implementation tokens remain unavailable.

The extra review found a cause-classification gap missed by shared acceptance.
Retain that lesson and its reproducible evidence without treating framework
interruption as domain correctness, process containment, durability or security.
Stop for independent correction/report/ADR review and explicit human architecture
approval. No merge, issue closure, production dependency adoption or engine
implementation occurred.

## 2026-12-07 — Human approval of conventional TypeScript orchestration

After reviewing PR #16 at `6d47903330907c0a4bd598ffc5227f4e5b97581e`, the maintainer
explicitly approved Option A: conventional TypeScript for the initial production
orchestration engine. [Accepted ADR 0004](adr/0004-conventional-typescript-orchestration.md)
replaces its earlier selective Effect proposal and records the human approval.
The [comparative report](../experiments/effect-bakeoff/reviewer/REPORT.md), architecture
and ADR index now reflect that decision.

The initial preference for selective Effect changed after review: both candidates
passed final behavioral checks, but conventional TypeScript scored higher in
several independent categories, Effect required an additional post-submission
correctness correction, and no net engineering advantage justified the framework
for the initial engine. Maintainer familiarity, readability and reduced coupling
favor A. Original experimental results, scores, failed checkpoints, candidate
implementations and correction histories remain unchanged, including the prior
Option C proposal in Git history. Deferred benchmarks, unavailable actual agent
tokens and the incomplete weighted total retain their limitations.

Preserve framework-independent orchestration contracts, conventional provider
boundaries and the ability to replace the implementation. Effect remains an
evaluated alternative: reconsider selective use for complex execution graphs,
recurring concurrency/cancellation defects, increasingly complicated resource
lifecycles or excessive retry/recovery duplication. A future change requires
evidence and explicit human approval. Exact Effect 4.2.1 remains solely an
experimental dev dependency to reproduce the experiment, with no production use.

This update changes documentation only. `npm run check` and `git diff --check`
results and exact-head hosted evidence are recorded in PR #16. Architecture
approval is distinct from final PR review and merge approval. Stop for independent
final review; no merge, issue closure or production implementation is authorized.

## 2026-12-07 — Architecture synthesis after Issue #11

PR #16 was merged and Issue #11 closed; the human-approved conventional TypeScript
architecture is recorded in ADR 0004. The original candidate PRs were closed
without merging. The [architecture synthesis](architecture-synthesis.md) captures
maintainer discussions on provider independence, PM/EM roles, responsibility-based
agents, institutional knowledge, context assembly, recovery, preflight, observability
and the Control Room. Issue #17 preserves these ideas as proposals, not new accepted
ADRs or implementation authority. The next proposed priority is enforceable
execution boundaries followed by a small CLI-first vertical slice. No runtime or
dependency changes are included; independent review and human merge approval remain
required.

## 2026-12-07 — Issue #19 bounded native containment and preflight

Assignment A preserves the Codex adapter, Effect experiment, dependencies and
quality gates. The [evidence report](native-containment-spike.md) records exact
launch/runtime conditions, threat model, profile commands, failed/unverified
capabilities and the autonomy gate. Existing repository-local Node 24.22.3 and
npm 11.20.0 were used instead of launch Node 26; installed Git 2.56.0 and Codex
0.172.0 required scoped executable access. No account inspection or model call.

The final synthetic filesystem comparison matched all 48 declared observations.
Baseline broad reads contradict repository-only containment; dedicated reviewer
and builder profiles denied the tested negative paths while allowing role-specific
workspace/scratch operations. Initial OpenSSL startup and conflicting scratch-deny
failures remain recorded. No real sensitive path or external service was probed.

Ordinary descendant cleanup was independently observed after exit, cancellation
and timeout. A detached descendant survived root return and kept writing its
heartbeat, demonstrating a mandatory boundary failure. The experiment stopped;
the self-expiring child was subsequently observed gone and all fixtures removed.
The real preflight deliberately returned false with missing mandatory deployment
evidence; native/profile help alone proves no security. Network, provider,
resource and integration capabilities remain unverified. Recommend a separately
approved isolated Linux/container/VM evaluation, without implementing fallback.

Hosted CodeQL identified three medium code-construction alerts in the initial
probe harness. Replaced generated JavaScript with a fixed TypeScript fixture and
data arguments; added quoted-path/source-like-marker and observer-error regressions.
Only ENOENT can now establish observer-confirmed absence. The report preserves
native measurement provenance at `20556a0`; the revised transport was not run
natively after the failed process boundary and remains unverified in that respect.

Locked dependency installation and the full local check passed: 366 tests,
including 35 new tests, with two existing performance tests skipped, type checking,
lint, formatting and build. Final-head hosted validation is recorded in the draft PR. Stop for independent
review and human approval; no merge or production orchestration is authorized.

## 2026-12-07 — PR #20 independent review correction R1

Independent review at `9fa3b1db52fbf774dfec247374f2879ad44064e7` found that
heartbeat/observer failure after both initial absence flags became true could
still produce a verified lifecycle classification. The narrow experimental
correction requires explicit observation completion, verified terminal behavior,
both absence confirmations and owned cleanup. Positively observed survivor evidence
retains failed precedence; incomplete or uncertain evidence remains unverified.

Four deterministic regressions cover the actual observer exception path using
mocked process/file observations, unconfirmed cleanup, complete success and
survivor precedence. No Codex/native probe or detached-process experiment was run.
Historical native observations and final-source validation limitations are
unchanged; autonomy remains false. Local and exact-head hosted results are recorded
in PR #20. Stop for independent final review and human merge approval.
Local R1 checks passed: four focused regressions, 370 full-suite tests with the
two existing performance tests skipped, type checking, lint, formatting, build
and diff checks. Locked dependency installation passed without dependency changes.

## 2026-12-08 — Issue #22 isolation feasibility research

Read the full approved issue, repository guidance, accepted ADRs, architecture
synthesis and historical native findings. The
[research report](isolated-execution-feasibility.md) compares Docker on Linux,
Colima and Docker Desktop on Intel Mac, dedicated Lima VMs, Linux primitives and
Podman as a secondary alternative, using dated primary documentation.

Recommend one dedicated Colima x86_64 VM with a hardened disposable Docker worker
as the first synthetic candidate; use a plain Lima VM fallback if nesting needs
unsafe container privileges. These are proposals, not adoption. Bounded explicit
path discovery found no evaluated runtime; Node 24.22.3, npm 11.20.0, Git 2.56.0
and Codex 0.172.0 were observed. Codex exec-server help is explicitly experimental;
its presence does not establish complete remote tool routing or credential safety.
The report records the Colima/Lima Intel VZ documentation discrepancy.

Authentication and provider/tool credential separation remain blockers. Retain
the failed detached-process finding and its historical source limitations. Define
external lifecycle ownership, resource limits, immutable governance, validated
file transfer and separate provider/tool/integration authority before live work.
The proposed bounded experiment uses synthetic fixtures only and requires a new
approved issue for installation, images, runtime startup and scoped tests; actual
authentication/provider execution needs later separate authorization.

Documentation only: no code, dependency changes, accepted ADR, runtime startup,
image download, containment experiment, credential inspection or model call.
Local checks and exact-final-head hosted Quality/CodeQL evidence are recorded in
the delivery draft PR. Stop for independent review and human approval; no merge
or live autonomous execution is authorized. The #21 design backlog is unchanged.

## 2026-12-09 — Issue #24 shared domain and synthetic plan validation

Implemented version 1 work-item, assignment, plan, evidence, usage and event
contracts in conventional TypeScript. The [contract guide](shared-domain-contracts.md)
records the boundary checks and links the lean and higher-risk fixtures. Assignment
composition retains separate evidence for each responsibility. Trusted policy can
require standalone specialists or prohibit combinations; permissions are the
intersection of explicit grants. A review needs a distinct planned session and a
dependency path to every implementation assignment, and all acceptance criteria
need independent verification coverage.

Kept policy and the exact approved work-item snapshot separate from proposal data.
The validator returns no dispatch grant. Requested/effective limits are checked
against trusted ceilings; token intent is advisory only. Unavailable telemetry
stays distinct from zero. The Issue #21 design discussion informs composition and
economic sustainability, not automatic routing or cost estimates.

Preserved the experimental baselines, accepted ADRs, dependencies, quality gates
and containment findings. No live probes, provider calls, workflow engine,
interfaces or skill content were added; security validation proceeds separately
and live autonomy remains prohibited.

Locked installation and the full local quality gate passed using repository-local
Node 24.22.3 and npm 11.19.1: 479 tests passed, including 109 new synthetic cases,
with two existing performance tests skipped. Hosted exact-head evidence is
recorded in the delivery PR. Stop for independent review and human merge approval.

## 2026-12-09 — PR #25 independent review correction R1

At `24e2014`, a separate documentation assignment with its existing authorized
feature write passed validation even when it depended on independent review.
The regression reproduced that acceptance before the fix. Trusted policy now
classifies requested scope/permission pairs. Every potential deliverable writer
must precede independent verification, and reviewers cannot request those
permissions. Separately classified scratch/evidence writes remain allowed when
granted. The contract guide records the distinction; exact-head evidence is in
the draft PR. No live execution authority, containment or dependency changes.

## 2026-12-09 — Issue #26 deterministic Auto planning

Implemented Auto as a synthetic proposal in the shared TypeScript core. The
[Auto contract guide](shared-domain-contracts.md#deterministic-auto-planner)
records the trusted revision-bound inputs, modest routing table, structured
rationale and blocked outcomes. Core engineering and independent verification
compose for eligible work; design and specialists are added according to the
attested signals and baseline policy. Grouping preserves every necessary
permission intent inside the common grants. The existing validator remains the
final gate, including R1's prohibition on verification preceding any
deliverable writer.

Determinism is tested on equivalent reordered inputs. The fixtures also cover
lean work, customer experience, high-impact changes, unresolved assessments,
invalid approvals, missing resources, permission splits and validator failures.
No model calls, live authority, new dependencies or provider assumptions were
introduced. The [Issue #21 discussion](https://github.com/djb123/agentic-software-factory/issues/21#issuecomment-7570324226)
informs future profiles and evaluation; neither first-fit grouping nor assignment
count proves optimality or measured cost savings. The draft PR records local and
exact-head hosted validation for independent review and human merge approval.

## 2026-12-09 — Issue #28 synthetic execution and assignment lifecycle

Connected the shared validator and trusted Auto planning output to a bounded
in-memory DAG runner, following [ADR 0004](adr/0004-conventional-typescript-orchestration.md).
The [execution guide](synthetic-execution.md) records deadline equality, retry
classification, resource ownership, event bounds and evidence semantics. The
existing R1 plan rule orders every deliverable writer before independent
verification; the separate experimental R1 shows why a worker's unsolicited
cancellation must not be attributed to a human. In this slice, only the caller
signal can do that, and a latched cause survives sibling shutdown and late work.

Tests use controlled worker settlements and manual time. Following the Issue #11
shared driver correction, they observe stage progress before moving virtual time.
An explicit per-attempt usage trace avoids incomplete totals and overflow
accounting. Metadata is not artifact verification, synthetic readiness is not a
real-world gate, and joining cooperative calls is not external containment.
No dependencies, experimental baselines, quality gates, authority boundaries or
accepted ADRs changed. The draft PR records local and exact-head hosted
validation for independent review and human merge approval.

## 2026-12-09 — Issue #30 synthetic quality gates and bounded revisions

Extended the shared synthetic runner with a caller-owned mandatory gate list,
an explicit correction ceiling and engine-owned revision/session identity.
Correction closes cycle admission but lets owned siblings settle, so a terminal
failure cannot be displaced by a correctable result. Replaying the authorized
DAG, rather than selectively resetting nodes, preserves writer ordering and
makes every revision's independent verification and gate coverage fresh. The
attempt counters, deadline, permissions and approved plan do not reset.

The [execution guide](synthetic-execution.md#revision-identity-classification-and-coverage)
records the correction allowlist, scope checks, telemetry and bounded trace.
Deterministic fixtures cover stale and absent evidence, cancellation and
deadline equality at transitions, terminal sibling races and Auto-to-readiness.
No live commands, dependencies, integrations, experimental changes or new ADRs
were introduced. Validation and exact-head hosted checks are recorded in the
draft PR; independent review and human merge approval remain required.

## 2026-12-12 — Issue #33 provider-managed execution direction

The maintainer accepted [ADR 0005](adr/0005-provider-managed-supervised-execution.md)
to keep engineering orchestration and governance in the factory and delegate
execution and sandbox enforcement to established harnesses where supported and
verified. Phase 1 starts from the completed synthetic slice and prioritizes
foundational skills, a provider-neutral CLI and diagnostics, and a minimal
simulation UI. Supervised Codex execution requires a separate acceptance issue,
independent review and explicit human authorization. The read-only spike is not
certification, and unattended operation stays prohibited.

Recorded the [Issue #32 preflight disposition](isolated-execution-feasibility.md#issue-32-preflight-outcome):
stock Colima/Docker and Lima/VZ were no-go; plain Lima/QEMU was unverified. No
Phase B cases ran. The provisioning proposal is withdrawn and deferral or
closure as no-go is recommended for human review. The native unwanted-read and
detached-child observations and the proposed containment tests remain intact.
No runtime implementation, dependency changes, external runtime installation
or security setting changes are part of this decision. The draft PR records
validation for independent review and human merge approval.

## 2026-12-12 — Issue #35 foundational SDLC skills evaluation

The [static evaluation](foundational-sdlc-skills.md) pins the public Agent Skills
specification and relevant Pocock and Osmani sources. Recommend adapting
implementation and independent review methods in original wording, and creating
specification, QA, security review and evidence reporting methods. Whole-pack
installation, tracker and deployment assumptions, and third-party text reuse do
not fit the foundation. No candidate content was installed, executed or copied.

Proposed portable `SKILL.md` packages with a separate catalog, context policy and
permission grants, plus a baseline protocol with per-family synthetic scenarios
and per-accepted-story evidence. Authoring and deterministic selection fixtures
need separate issues, not provider access. Behavioral trials and any external
adoption need separate authorization; [ADR 0005](adr/0005-provider-managed-supervised-execution.md)
and existing contracts are unchanged. The draft PR records local and exact-head
hosted checks and stops for independent review and human merge approval.

## 2026-12-12 — Issue #37 foundational skill authoring

Authored the first two portable methods, implementation and independent code
review, at version 1.0.0 under Apache-2.0. The [authoring record](foundational-skill-authoring.md)
preserves pinned intellectual provenance, the maintainer pattern and static
inspection. Keeping the [four scenarios](foundational-skill-scenarios.md) outside
the packages keeps future evaluation oracles out of the assignment context.

The builder provides criterion-level observations; a fresh reviewer examines
the exact completed revision without editing it. Neither provides publication
authority or substitutes for deterministic gates. No candidate installed, live
trial run, catalog built or execution permission changed. Independent review
and human merge approval remain required.

## 2026-12-12 — Issue #39 remaining foundational skill authoring

After maintainer approval, authored specification, QA and acceptance verification,
security review, and delivery and evidence reporting as four original Apache-2.0
packages at version 1.0.0. The first two packages are unchanged. The
[authoring record](foundational-skill-authoring.md) documents the six-method
static review, provenance and package sizes. The [scenario descriptions](foundational-skill-scenarios.md)
now cover all six families with twelve inert cases; none ran.

The packages distinguish specification decisions, builder observations,
independent engineering, acceptance and security evidence, and the final
draft handoff. None grants access or substitutes for gates or human approval.
Catalog and synthetic selection validation are next under separate approval;
the packages are not integrated or behaviorally validated. No runtime, domain,
dependency, provider or permission changes were made. The draft PR records
validation and stops for independent review and human merge approval.

## 2026-12-13 — Issue #42 local skill catalog and synthetic selection

Pinned the six unchanged Apache-2.0 packages in a caller-owned TypeScript
[index](../src/skills/foundational-index.ts), using SHA-256 for the full
instructions and bundled license. The loader checks exact inventories,
strict UTF-8 and a literal frontmatter subset without adding a YAML parser or
any dependency. It validates a trusted checkout, not hostile filesystem races.

The [catalog-backed fixture](../tests/fixtures/catalog-story.ts) opts into the
existing registrations and routes. It checks every assignment after Auto and
plan validation, before simulation. Implementation receives its skill; compatible
QA and code review keep both methods in an independent assignment; security
keeps its standalone placement when required. Specification and delivery are
registered but not routed. Baseline comparisons preserve coverage, evidence,
dependencies, grants, context, capabilities and execution limits. The runner,
mandatory gates and domain schemas are unchanged. The manifest carries exact
refs, digests, order and UTF-8 body bytes without exposing instructions.

The [catalog and selection record](foundational-sdlc-skills.md#implemented-local-catalog-and-selection)
explains the two-skill/8,192-byte ceiling, fail-closed behavior, version updates
and filesystem limitations. These are deterministic structure and selection
checks; none of the behavioral scenarios ran. Issue #41 remains separate
refinement design, followed by CLI and simulation UI work. Provider acceptance,
independent review and human approval are not inferred from local checks.

## 2026-12-13 — Issue #41 interactive discovery design

After the catalog merge, outlined one [fixture-first discovery flow](interactive-discovery.md)
for new ideas and unclear issues, with a direct review path for complete stories.
Read-only reference review favored evidence-first material questions and visible
prerequisites over exhaustive interview rounds. The design keeps decisions
in bounded in-memory state, reopens dependents after changed answers, and
hands a draft to the existing specification method rather than creating an
execution assignment. Content approval, issue publication and authorization
to plan or execute remain distinct; stale sources require re-review.

The roadmap brings the lightweight flow into Phase 1, leaves richer workspaces
in Phase 2 and records the scope change in [proposed ADR 0006](adr/0006-phase-1-lightweight-discovery.md).
No code, skill package, integration, permission or dependency changed. The
follow-up assignments require separate approval, and the design stops at a
draft PR for independent review and explicit human merge approval.

## Issue #45 — Bounded synthetic discovery core

Recorded the maintainer's explicit December 13, 2026 acceptance of
[ADR 0006](adr/0006-phase-1-lightweight-discovery.md) following PR #44. That
sequencing decision is distinct from implementation review and merge approval
and does not change ADR 0005 or security policy.

Implemented a single in-memory discovery owner for versioned ideas and exact
issue revisions, with explicit fixture limits, dependent prompt reconsideration
and a specification handoff. The [contract and simulation traces](discovery-core.md)
show the direct-review paths, incomplete drafts, criterion identity changes and
baseline preservation. The existing specification package, catalog and
planning/execution contracts are unchanged. Exact content approval and mediated
synthetic publication/read-back remain the next separately authorized assignment.

## Issue #47 — Exact review and synthetic publication

Added a [fixture publication boundary](discovery-core.md#exact-review-and-synthetic-publication)
over the existing discovery session, without another reducer or changes to
planning and execution contracts. Immutable owner-held previews bind the exact
title and body and their governing context. Content approval and one-shot write
authorization are distinct, and only verified read-back yields a synthetic
snapshot. A direct baseline review verifies without a write and preserves the
original approval. The fixture conditionally updates its own revision and stops
for human reconciliation on an uncertain write or read-back instead of retrying.

The deterministic tests check exact issue bytes and call counts, stale and forged
authority, concurrent edits, reconciliation stops and separate planning inputs.
This is not evidence of GitHub conditional-write support or provider behavior.
The next separately approved work is provider-neutral CLI and diagnostics, then
the minimal local SvelteKit simulation UI. No live integration or execution
authority was added.

## Issue #49 — Functional Factory simulation CLI

Added a [checkout-local Factory CLI](factory-cli.md) for interactive and
scripted fixture discovery, refinement, exact review, synthetic publication
and baseline verification. A trusted controller holds one discovery session
and the publication handles; terminal and replay presentation do not implement
their own transitions. The approved fixture uses the publication owner's
unchanged exact content formatter. Replays preserve expected revisions and
deterministic time. The terminal supports explicit cancellation, bounded
input and plain-text presentation with escaped controls.

The executable tests spawn compiled Node entry points with synthetic input;
controller tests compare normalized actions to direct discovery replay and
exercise exact authority, stale and blocked reviews, and write reconciliation.
Doctor checks the current Node runtime and reports simulation capabilities
without inspecting credentials, invoking tools or reaching services. No new
dependency, live execution, persistence or UI was added. Next under separate
approval: UI shell, lifecycle and authorization design, then the minimal
SvelteKit Control Room simulation.

## Issue #52 — Guided CLI experience and explicit demo mode

Maintainer terminal testing showed that asking fixture questions under a real
intake command blurred the line between examples and live work. The
[Factory CLI](factory-cli.md) now previews idea intake without analyzing or
keeping it, reports unavailable live refinement, and starts sample interviews
only through an explicit demo menu or selector. The legacy headless aliases
still play the same deterministic fixtures.

The guided view shows the focused question, tradeoffs and optional context.
Progress counts currently answered required decisions, so it can move backward
when a choice is reopened. Numbered input translates to the shown question and
revision; refresh doesn’t restore an old answer. Exact review shows what would
change and keeps approval, write authorization and simulated publication
separate. The trusted controller, discovery owner, and publication owner still
enforce every transition. Doctor separates unavailable features from checks
that were not run. Compiled executable tests and actual terminal transcripts
support separate engineering and human UX reviews; no live capability was
added.

## Issue #54 — Local Control Room boundary

Following human UX acceptance of the guided CLI, proposed a fixture-only
[Control Room design](local-control-room.md) and
[threat model](local-control-room-threat-model.md). The foreground launcher
owns a loopback listener and explicitly pairs a browser document; the shared
controller still owns exact review and synthetic publication authority.
Separating launch credentials from workflow authority avoids treating a
browser session, local address or visible button as an approval.

[ADR 0007](adr/0007-local-control-room-boundary.md) records the local SvelteKit
direction, including the desktop alternatives considered. The proposed
implementation slices start with launch/security and a minimal shell, then
add guided discovery and synthetic verification. No server, dependency,
provider, integration or security probe was added. Quality-gate evidence
belongs to the [design PR](https://github.com/djb123/agentic-software-factory/pull/55).

After favorable independent review of the draft, clarified three requirements:
read-only recovery of already verified evidence, immediate server-side
revocation with browser revalidation and no remote-erasure claim, and
unambiguous control-character display without changing approved bytes.

On December 15, 2026, the maintainer confirmed final independent architecture
and security review passed and explicitly accepted ADR 0007 and the Control
Room architecture. Only the design was accepted. PR #55 still requires human
merge approval, and the first implementation slice needs a separately approved
issue. No implementation began.

## 2026-12-15 — Issue #56: first local Control Room slice

The approved runtime is one foreground CLI process over the production
SvelteKit Node adapter. The browser has a public pairing shell and two narrow
JSON routes, not a second workflow engine or any authority over the existing
CLI demos. A launch seal couples the compiled CLI and web output, and the
outer Node gate admits only the exact numeric loopback authority and
content-addressed client assets.

The public npm registry returned 404 for Simar UI, including 1.2.1. The
maintainer approved the unchanged compiled CSS from upstream
`4d6bcb5cba9d93a25c271b17b6ce5e1182e14cc4` in this slice only. Provenance,
checksum, notices and the npm migration criteria are recorded
[with the vendor copy](../control-room/vendor/simar-ui/README.md). Native HTML
and Svelte own every interaction; no Simar JavaScript or external resources
are used. See the [Slice 1 notes](control-room-slice-1.md) for evidence and
review limits.

The human UX follow-up found that the browser was not using the session
lifetime supplied at pairing. The shell now distinguishes a rejected pairing,
a failed recheck, and a known expiry; the foreground terminal reports normal
expiry. The code window, idle and absolute limits, and terminal-only renewal
policy are unchanged. The [follow-up notes](control-room-slice-1.md#pairing-follow-up-during-human-ux-acceptance)
record the timer mechanics, reproduction limits, and separate UX proposals.

The independent [PR #57](https://github.com/djb123/agentic-software-factory/pull/57)
follow-up separated a browser's pairing expiry from launcher shutdown, verified
the foreground process group before taking raw terminal mode, and made terminal
disposal unconditional. Browser tests exercised hidden-pane pairing, retry
focus and forced colors; isolated runtime tests covered the previously missing
non-loopback, PTY hangup, abrupt restart and helper-exit observations.
No time limit or Slice 1 authority changed.

The accessibility follow-up kept the paired public shell and section heading
mounted during revalidation without retaining private details. Keyboard retry
stays focused unless the control is removed after success, and a late reply
does not override focus the operator moved. The native readiness description
list is unchanged. Session warnings and extensions remain separate in Issue #58.

## Issue #59 — Simar UI stylesheet from npm

The published `simar-ui@1.2.1` CSS and notices match the temporary copies
from #56 byte for byte. The build now imports only the minified CSS export
and retains the [notices](../control-room/vendor/simar-ui/README.md).
The original digest still guards the installed stylesheet. Svelte continues
to own interactions under ADR 0007.

## 2026-12-16 — Issue #61 separate UI and UX reviews

Registered two original read-only [methods](foundational-skill-authoring.md#issue-61--ui-and-ux-review-100).
Visual evidence can establish a contrast failure but cannot show whether a
user can recover after an update. Keep the findings independent and require
explicit caller selection. No routes, grants or context ceilings changed.
Package and selection tests do not evaluate review quality. The four new
scenarios remain unexecuted; product review and human acceptance are separate.

## 2026-12-19 — Control Room pairing and time limits

[Issue #58](https://github.com/djb123/agentic-software-factory/issues/58):
the [design evaluation](control-room-pairing.md) recommends easier manual
entry and visible deadlines. The opener cannot identify a document, and
renewing browser access cannot extend a five-minute Discovery fixture.
Independent design reviews clarified draft recovery, competing grants and
the difference between idle and absolute expiry. No runtime or policy
change; human acceptance and timing experiments remain future work.

## 2026-12-19 — Issue #64 Control Room session design

The [session design](control-room-session.md) separates manual pairing help
and deadline warnings from [ADR 0008](adr/0008-active-use-renewal.md).
Meaningful interaction avoids interrupting typing; a button covers silent
reading. Either allows a stolen bearer to prolong access. The maintainer
accepted that trade-off on December 19 for local simulation only
([PR #66](https://github.com/djb123/agentic-software-factory/pull/66)).
Reassess before live integrations. Implementation and the duration trial
remain separately gated. No runtime changes or human trial results.

## 2026-12-19 — Manual Control Room pairing (#67)

[Issue #67](https://github.com/djb123/agentic-software-factory/issues/67)
keeps the existing launcher proof and clocks. A single browser field accepts
both entry formats without broadening server parsing. A dropped reply after
redemption is ambiguous, so recovery points to destructive replacement rather
than retry. [Browser evidence and remaining human checks](control-room-slice-1.md#manual-pairing-acceptance-67)
separate automated focus checks from actual speech and profile selection.

## 2026-12-22 — Control Room session deadlines ([#68](https://github.com/djb123/agentic-software-factory/issues/68))

Protected reads now return separate launch clocks from one admission sample.
Request-start bounds can end early; losing a little local time is preferable
to extending a deadline on refresh. Visible countdowns are separate from
deduplicated speech. No polling, activity renewal or new workflow. Focused
clock, launcher and Chromium checks exercised warnings, concealment and stale
responses. [Human acceptance and deferred editor cases](control-room-slice-1.md#session-and-voiceover-acceptance-68)
remain separate from automated evidence.

## 2026-12-22 — Local active use ([#69](https://github.com/djb123/agentic-software-factory/issues/69))

Implemented generation-only renewal under ADR 0008. A protected read after
a lost response establishes current timing, not who reset it. Independent
review caught a fractional cooldown boundary and competing warning and
confirmation text. Keep a stable button, brief visible feedback and one
polite announcement. See the [manual checklist](control-room-slice-1.md#manual-accessibility-checklist-69).
No duration trial, Discovery workflow or live integration was added.

## 2026-12-22 — Discovery visual checkpoint ([#65](https://github.com/djb123/agentic-software-factory/issues/65))

Stages 1–3 reuse the CLI fixtures, controller and safe status projection. The
paired workspace can start and cancel samples; its decision cards remain
read-only pending visual review. The five-minute clock is independent of idle
renewal. The maintainer's prototype supplied the factory scene, mark and two
OFL fonts, not browser logic. Four new SVGs represent the actual CSV options.
Answer interactions, exact review and independent acceptance remain pending.

## 2026-12-22 — Interactive Discovery and exact review (#65)

After visual approval, kept the decision rail and live draft, joined the
factory roof, and made global navigation horizontal across sections. Only
explicit confirmation records a choice. The shared controller owns revisions,
invalidation and exact issue content; display does not convey authority.

Independent security review led to metadata-free errors and offline expiry
coverage. UI review caught narrow navigation clipping and focus order. UX
review led to explicit loss guidance, local warnings and focus after Discuss
and Clear. Rechecks found no remaining blockers. See the [acceptance
walkthrough](control-room-slice-2.md) for browser evidence and remaining
human checks. Broader session instrumentation stays with #75.

## 2026-12-29 — Desktop-first planning ([#77](https://github.com/djb123/agentic-software-factory/issues/77))

The maintainer selected Electron to remove the terminal and pairing handoff
from daily use. Tracing #76 showed that the Discovery owner already separates
fixture commands from HTTP. [Proposed ADR 0009](adr/0009-desktop-first-control-room.md)
keeps that owner behind a narrow bridge. The [plan](desktop-control-room.md)
calls out the unlocked-window risk and loss of work on reload for review.
Architecture review revised the desktop proposal. Both the owner and shared
session enforce duration today. The plan removes both desktop cutoffs and
separates duplicate prevention from receipt retention so a long-running
window can still cancel and restart samples after 256 commands.
No desktop build was attempted. Browser policy stands and #75 is deferred
during planning.

## 2026-12-29 — Electron desktop foundation (#79)

The maintainer accepted [ADR 0009](adr/0009-desktop-first-control-room.md).
Built a static SvelteKit entry sharing the paired browser's navigation and
Discovery workspace. A nonpersistent Electron session serves verified assets.
The shared owner uses a desktop-only clock policy and numbered rolling
receipts. Browser and CLI timing remain independent.

The first packaged run exposed a hydration failure. SvelteKit updates history
without replacing its document. Binding authority to the committed frame and
checking its exact URL lets the shell hydrate without treating that update
as a new document. Independent architecture, security, UI and UX reviews
prompted fixes to retained-command verification, input validation, read
concurrency, navigation, reload races, keyboard focus and recovery guidance.
See [validation evidence](desktop-validation.md) for the Intel Mac results
and remaining physical and cross-platform checks. No distribution or new
execution authority was introduced.

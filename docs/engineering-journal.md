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

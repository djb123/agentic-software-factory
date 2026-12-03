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

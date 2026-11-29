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

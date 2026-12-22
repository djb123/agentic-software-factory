# Repository instructions for coding agents

## Authority and boundaries

- The assigned, approved GitHub Issue is the source of truth. Read the complete
  issue, acceptance criteria and exclusions before implementation.
- Read the [project status](docs/project-status.md) for context. Update it in
  the same PR when capabilities, decision status or priority order change.
  Replace stale entries and retire completed priorities. Keep history in the
  [engineering journal](docs/engineering-journal.md), rationale in
  [ADRs](docs/adr/README.md) and implementation scope in approved issues.
- Inspect the repository and working tree first. Preserve existing changes and
  report conflicts or blockers rather than bypassing requirements.
- Restrict filesystem exploration and modifications to this repository. Do not
  search parent or home directories for instructions or credentials. Report any
  required access beyond the authorized boundary. Use least-privilege filesystem,
  network and service permissions.
- Work on a dedicated issue branch; never commit directly to `main` or merge a PR.
  Independent review and human approval are required before merging.
- Do not change globally installed tooling without approval. Never commit secrets
  or sensitive execution artifacts.

## Implementation

- Favor minimal, readable, maintainable TypeScript with strict type checking.
- Avoid premature abstractions and unnecessary dependencies. Validate external
  inputs at system boundaries, separate business logic from service integrations,
  and make failures explicit and actionable.
- Follow [engineering standards](docs/engineering-standards.md) and keep the
  [architecture](docs/architecture.md) and [journal](docs/engineering-journal.md)
  accurate. Use [ADR conventions](docs/adr/README.md) for significant decisions.
- Treat pending technology candidates as undecided. Do not introduce future
  technologies or capabilities unless explicitly authorized by the assigned,
  approved GitHub Issue. Roadmap entries do not authorize implementation; preserve
  the issue's exclusions and avoid unrelated scope expansion.
- Use synthetic factory execution only until a separate supervised provider
  acceptance issue authorizes a verified profile. Preserve provider permission
  approvals; do not bypass missing capabilities, escalate automatically, run
  unattended, or provision external runtimes from roadmap entries. See
  [execution authorization](SECURITY.md#execution-modes-and-authorization).
- UI and UX review remain separate disciplines.

## Quality and delivery

Use Node.js 24 LTS and npm 11. Install locked dependencies with `npm ci`, then run:

```sh
npm run check
```

This runs type checking, linting, formatting checks, tests and the TypeScript
build. Do not skip failing checks. Before committing, inspect the complete diff
and staged files for acceptance-criterion coverage, secrets and generated files.

The PR must include the implementation summary, important technical decisions and
rationale, acceptance-criterion status, actual validation results, outstanding
concerns and an issue closing reference. The builder's self-review does not replace
independent review. Report blockers with actionable details.

Repository instructions guide behavior; they do not enforce security boundaries.
Git worktrees provide code isolation, not security sandboxing. Agent execution
must enforce and test filesystem boundaries and least-privilege access before
autonomous operation.

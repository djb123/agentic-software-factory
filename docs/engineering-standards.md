# Engineering standards

## Scope and design

The approved GitHub Issue is the source of truth. Read its full requirements,
acceptance criteria and exclusions before coding. Report blockers or ambiguous
requirements instead of silently bypassing them. Use a dedicated branch and PR;
never commit directly to `main` or merge without human approval.

Favor simplicity, readability and maintainability. Use conventional, strict
TypeScript and small functions. Avoid speculative abstractions and unnecessary
dependencies. Keep business logic separate from service adapters. Validate
external input at system boundaries before trusting it; make failures explicit,
actionable and safe to report without revealing secrets.

Candidate technologies remain undecided until a separately approved evaluation
records evidence and a decision. Do not install future technologies merely because
they appear on the roadmap. Update architecture documentation and ADRs when
approved decisions change.

## Development and dependencies

Use Node.js 24 LTS and npm 11. Keep `package-lock.json` committed and use `npm ci`
for reproducible installation. Explain every dependency and use supported,
compatible versions. Keep the package private. Do not change globally installed
tooling without approval.

ESLint checks JavaScript configuration and TypeScript source/tests. Prettier owns
formatting. The base TypeScript configuration checks source and tests, while
the build configuration emits source only. Treat compiler errors, lint warnings,
formatting differences and test failures as quality gate failures.

## Testing and quality gates

Before submitting a PR, run:

```sh
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
```

After installation, `npm run check` runs all five quality checks in that order.
GitHub Actions repeats them for pull requests and pushes to `main`.

Keep tests deterministic and focused on observable behavior. Future features
should cover meaningful success cases, invalid boundary inputs and actionable
failure cases, without using live credentials or external services for unit tests.
The bootstrap smoke test verifies that Vitest can import the TypeScript source;
it does not claim to validate factory behavior that has not been implemented.

Report actual commands and outcomes in PRs. A local pass is not evidence that a
hosted workflow has passed. Do not disable checks or weaken strictness to conceal
failures.

## Security and execution

- Restrict exploration and changes to the assigned repository; report required
  access that exceeds the authorized boundary.
- Use least-privilege filesystem, network and service permissions.
- Never commit credentials, tokens, environment files or sensitive execution
  artifacts such as prompts, traces and logs. Review the staged diff and file list.
- Keep dependency caches, build output and local worktrees ignored.
- Do not assume `.gitignore` prevents disclosure; already tracked files and
  sanitized examples still need review.
- Git worktrees provide code isolation, not security sandboxes. Future autonomous
  execution must enforce and test filesystem boundaries, including rejected
  out-of-repository reads and writes.
- Verify reference implementation licensing before copying code or skills.

## Review and delivery

Review the diff against every acceptance criterion and exclusion. Require
automated quality checks and an independent reviewer before merging. Apply
security review according to risk; treat UI and UX review as separate disciplines.
The builder's self-review supplements independent review and cannot replace it.

PRs must contain an implementation summary, technical decisions and rationale,
acceptance-criterion status, actual check results, limitations and an issue link
with a closing reference when appropriate. Humans approve merging. Repository
administrators must configure branch rules to enforce passing checks and reviews;
adding a workflow alone does not establish those rules.

Record meaningful milestones and lessons in the engineering journal. Preserve
durable architectural decisions as ADRs without storing sensitive execution data.

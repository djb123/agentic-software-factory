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

### Shared core and interfaces

Follow [ADR 0002](adr/0002-cli-first-local-first-direction.md) and its
[Issue #9 extension](adr/0003-phase-1-local-ui-and-shared-core.md). For interface priority and sequencing, follow
[ADR 0009](adr/0009-desktop-first-control-room.md). Desktop is the primary
local simulation experience. The factory must remain fully usable without the UI. Keep engineering
policy, configuration, validation and orchestration in one shared TypeScript core;
interfaces and service adapters must not duplicate them.

Define typed execution events and interface boundaries during core development,
including stage progress, available usage, quality results, errors, blockers and
PR links. Future implementation specifications must address local server lifecycle,
authorization, sensitive data, event/state delivery and prevention of duplicate
execution across interfaces. These are future requirements, not existing features.

### Agent skill evaluation

Agents are specialized engineering responsibilities; skills are reusable methods;
orchestration manages deterministic execution, policy and state; tools provide
capabilities within authorized boundaries. Instructions and skills do not enforce
permissions or replace deterministic gates.

Phase 1 has a future foundational skill evaluation milestone. Evaluate external
skills only for a concrete approved engineering need. Before adoption, review
licensing and reuse rights, provenance, instruction quality, bundled scripts,
requested filesystem/network/service permissions, compatibility, maintenance and
security implications. Never install a broad skill library simply for coverage.

Use an appropriate baseline (the current method without the candidate, or an
already approved skill), comparable approved tasks, the same acceptance criteria
and recorded runtime/model/tool conditions. Predefine success thresholds relevant
to the task and record limitations rather than inferring general superiority from
one run. Compare:

- Acceptance criteria satisfied and independent review findings by severity.
- Required revision cycles and human interventions.
- Input, cached input and output tokens when available, and execution duration.
- Unauthorized or unexpected behavior, including boundary/policy violations.

Record evidence, tradeoffs and an adopt/reject/defer recommendation in the journal;
use an ADR for significant architectural consequences. Require human approval for
adoption and preserve execution boundaries; a quality or speed gain does not waive
unauthorized behavior. Prefer a small curated collection with demonstrated value.
Issue #9 authorizes no external skill installation or live evaluation. Issue #11 subsequently evaluated Effect; [ADR 0004](adr/0004-conventional-typescript-orchestration.md)
accepts conventional TypeScript for the initial orchestration engine. Effect remains
an experimental dependency only.

## Development and dependencies

Use Node.js 24 LTS and npm 11. Keep `package-lock.json` committed and use `npm ci`
for reproducible installation. Explain every dependency and use supported,
compatible versions. Keep the package private. Do not change globally installed
tooling without approval.

The committed root `.npmrc` sets `engine-strict=true`, making npm installation
reject versions outside the Node.js `>=24 <25` and npm `>=11 <12` ranges in
`package.json`. npm reports `EBADENGINE` with required and actual versions. If it
fails, select Node.js 24 with npm 11 (for example, `nvm use` if already installed),
verify `node --version` and `npm --version`, then rerun `npm ci`. A repository-local
runtime is also acceptable; do not change global tooling without approval.

Issue #3 evaluated relying on `.nvmrc` and advisory `engines` alone, npm's built-in
strict engine check, and a custom version-check script. Strict engines reuse the
existing version ranges, need no dependency or script, and fail during installation
before quality gates. `.nvmrc` still selects Node.js in CI. This is installation
validation, not a security boundary: npm flags can override it, and standalone
`npm run` commands do not revalidate engines. Always install with `npm ci` before
validation. Keep the committed `.npmrc` limited to non-secret project settings;
nested `.npmrc` files remain ignored and credentials must never be committed.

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
GitHub Actions repeats them for pull requests, pushes to `main` and manual runs.

Keep tests deterministic and focused on observable behavior. Future features
should cover meaningful success cases, invalid boundary inputs and actionable
failure cases, without using live credentials or external services for unit tests.
The bootstrap smoke test verifies that Vitest can import the TypeScript source;
it does not claim to validate factory behavior that has not been implemented.

Report actual commands and outcomes in PRs. A local pass is not evidence that a
hosted workflow has passed. Do not disable checks or weaken strictness to conceal
failures.

## GitHub Actions maintenance

Pin every `uses` reference, including GitHub-maintained Actions, to a full
40-character commit SHA with an adjacent exact release-version comment. For
Issue #3, the upstream GitHub API confirmed that `actions/checkout` tag `v6.1.0`
resolves to `d23441a48e516b6c34aea4fa41551a30e30af803`, and `actions/setup-node`
tag `v6.5.0` resolves to `249970729cb0ef3589644e2896645e5dc5ba9c38`. Both objects
are commits with verified GitHub signatures, checked on December 3, 2026.

Review pins during dependency maintenance and promptly after relevant security
advisories. Read upstream release notes, verify the exact release tag and commit
in the official repository using `gh api repos/OWNER/REPO/git/ref/tags/VERSION`,
and dereference annotated tags if necessary. Check the commit's provenance using
`gh api repos/OWNER/REPO/commits/SHA`. Update the SHA and version comment together
in a dedicated PR and verify hosted CI before human merge approval. Do not replace
pins with mutable tags. Preserve `contents: read`, the ten-minute job timeout and
all existing installation, type-check, lint, format, test and build steps.

Keep checkout's `persist-credentials: false`: quality checks do not need Git
credentials after checkout. This reduces credential persistence; it does not
remove the job token or create a security sandbox.

### Manual quality runs

The workflow includes `workflow_dispatch`, now present on the default branch with
a [verified successful manual run](post-launch-verification.md#workflow-execution-evidence).
GitHub requires the dispatch-enabled
workflow to exist on the **default branch** before manual triggering is available;
adding it only to an issue branch is insufficient. An agent must not merge merely
to enable dispatch. The normal PR trigger validates changes before human merge approval.

Once the updated workflow is on the default branch, a maintainer with write access
can select **Actions → Quality checks → Run workflow**, choose a branch and run it,
or use:

```sh
gh workflow run ci.yml --repo djb123/agentic-software-factory --ref BRANCH
```

Replace `BRANCH` with the intended branch, then inspect its actual run and commit
SHA using `gh run list` and `gh run view`. A dispatch request is not a passing check.
See [GitHub's manual-run documentation](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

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
- Under [ADR 0005](adr/0005-provider-managed-supervised-execution.md), keep
  assignment policy, authorization, evidence and governance in the factory;
  delegate execution, sandboxing and native approvals to established harnesses
  wherever supported. Keep provider details in adapters; do not provision a
  runtime through npm.
- Before any new real execution, require a separate
  [supervised provider acceptance milestone](../SECURITY.md#supervised-provider-acceptance).
  Check effective capabilities for the exact mode and assignment; do not
  assume parity between providers or between the factory and direct CLI use.
  Retain native approvals, require a human who can stop execution, and block on
  missing or unknown mandatory evidence. Unknown cleanup means quarantine and
  no further dispatch or publication until reconciled.
- Do not substitute CI or human supervision for containment. Preserve unattended
  boundaries and separate execution privileges from trusted GitHub delivery.
  Optional external containment requires a new, scoped authorization.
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

### Branch controls and single-maintainer governance

As of December 4, 2026, the repository is public and the active **Protect main**
ruleset targets the default branch. Read-only APIs confirm required PRs, zero
required approving reviews, required resolved review threads, the GitHub Actions
`quality` check (App ID `15368`), up-to-date branches, force-push/deletion blocks
and no bypass actors. See [current configuration and evidence](post-launch-verification.md).

Zero platform-required approvals support the single-maintainer workflow; they do
not waive independent review or explicit human merge approval. The human owner
must verify the complete diff, resolved review findings and passing hosted checks
for the exact final PR head. Builder self-review is insufficient. Agents must not
merge, change settings or obtain bypass authority. Branch rules cannot distinguish
agents and humans using the same credentials, nor contain agent execution.

#### Historical December 3 evaluation and recommendations

The following records the Issue #3 pre-launch conditions and recommendations.
Its private-plan restriction and temporary manual-enforcement status are historical;
the dated verification above describes current configuration. Retain this record
for decision traceability.

Read-only evaluation on December 3, 2026 confirmed that this is a private,
personal-account repository. Both
`GET /repos/djb123/agentic-software-factory/branches/main/protection` and
`GET /repos/djb123/agentic-software-factory/rulesets` returned HTTP 403 with
"Upgrade to GitHub Pro or make this repository public to enable this feature."
The authenticated user endpoint did not expose a plan name, so the subscription
name is unverified; the feature-specific responses establish that neither control
is currently available for this private repository under its present plan.
GitHub documents private-repository availability for
[protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
and [rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets).
No settings or subscription changes were made or are authorized by Issue #3.

If these controls become available, propose a rule targeting `main` that:

- Requires a pull request and the successful GitHub Actions `quality` status
  check from the `Quality checks` workflow, with the branch up to date before merge.
- Blocks force pushes and branch deletion, including routine administrator bypass.
- Sets required approving reviews to **zero** for the single-human-maintainer
  workflow: authors cannot approve their own PRs. Independent review evidence
  remains a documented merge prerequisite rather than an impossible owner approval.
- Limits any bypass or direct-update exceptions to the human owner for emergency
  recovery; agents and automation must not receive bypass authority. Where actor
  restrictions are supported, reserve merge/update authority for the human owner.

Require separate, explicit human approval of the concrete settings before applying
them. PR and status-check rules alone do not distinguish a human from an agent
using the same credentials. Human merge authority also requires agents to avoid
merge operations and use least-privilege credentials where available.

Until enforcement is available, use issue branches and PRs for every change;
never push directly to `main`, force-push it or delete it. The human owner verifies
the complete diff, independent review evidence and passing hosted `quality` check
for the current PR head before merging. Record review findings and their resolution
in the PR. Builder self-review is insufficient. This manual process cannot
technically prevent a credential holder from bypassing it; report that limitation
and keep merge authority with the human owner.

Record meaningful milestones and lessons in the engineering journal. Preserve
durable architectural decisions as ADRs without storing sensitive execution data.

### Public release and dependency licensing

Preserve the [historical release review and launch checklist](public-release-readiness.md)
and its narrow identity risk acceptance. The source is now public; use the
[post-launch verification](post-launch-verification.md) for current settings.
Review subsequent changes before future releases, requiring a separate human
publication decision. Neither report authorizes visibility or settings changes.

The project uses Apache License 2.0 while retaining `private: true`. Keep root
manifest and lockfile licensing metadata synchronized. Review licenses and bundled
notices whenever dependencies or distribution formats change, following the
[dependency licensing review](dependency-licensing.md). Inspiration is attribution,
not permission to copy implementation code or skills. Preserve third-party licenses
and any required notices when redistributing dependencies.

# Foundational skill authoring record

[Issue #37](https://github.com/djb123/agentic-software-factory/issues/37) follows
the [Issue #35 evaluation](foundational-sdlc-skills.md). This record is for
maintainers. It is not a catalog, registration, or input to a skill.
[Issue #39](https://github.com/djb123/agentic-software-factory/issues/39) adds
the remaining four methods in the same format.

## Initial packages

| Intended ID and version                                       | Relevant responsibility                                           | Caller-supplied context                                                                                                                      | Expected evidence                                                                                                                                                   |
| ------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`implementation`](../skills/implementation/SKILL.md) `1.0.0` | Software implementation (`implement` in the synthetic examples)   | Approved scope, criteria and exclusions; starting code and working state; project conventions, architecture and authorized checks            | Criterion-to-change and check references, observed red/green or justified alternative, regression and gate results, final revision/state, limitations               |
| [`code-review`](../skills/code-review/SKILL.md) `1.0.0`       | Independent code review (`code-review` in the synthetic examples) | Approved specification and exclusions, immutable base/head artifacts, project standards, available check evidence and independent assignment | Spec coverage and separate quality assessment at the reviewed head, severity and evidence for each finding, pre-existing issues and unverified checks distinguished |

These are original factory instructions under Apache-2.0. Each package carries
a full copy of the repository license: [implementation](../skills/implementation/LICENSE)
and [code review](../skills/code-review/LICENSE). The repository has no separate
NOTICE, and no third-party text, snippets, examples or assets are included.
Keep the applicable license and notices with the package when distributing it.

## Remaining packages

| Intended ID and version                                                         | Relevant responsibility                                                                                 | Caller-supplied context                                                                                         | Expected evidence                                                                                                             |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [`specification`](../skills/specification/SKILL.md) `1.0.0`                     | Requirements clarification and specification drafting (future; no current synthetic ID)                 | Request, constraints, known behavior, and approved scope and criteria snapshot if one exists                    | Observable criteria with stable IDs, exact approved snapshot retained, separate proposals, open decisions and approval status |
| [`acceptance-verification`](../skills/acceptance-verification/SKILL.md) `1.0.0` | Independent functional acceptance (future mapping to existing synthetic responsibility `qa`)            | Exact approved criteria, candidate revision, independent assignment, authorized test artifacts and observations | Criterion-level outcomes, case coverage and evidence at the candidate revision, actionable failures and unverified gaps       |
| [`security-review`](../skills/security-review/SKILL.md) `1.0.0`                 | Independent security assessment (future mapping to existing synthetic responsibility `security-review`) | Approved scope, fixed revision or profile and artifacts, security policy and authorized evidence                | Product and runtime findings with impact and mitigation, mandatory evidence gaps and policy disposition                       |
| [`delivery`](../skills/delivery/SKILL.md) `1.0.0`                               | Delivery handoff and evidence reporting (future; no current synthetic ID)                               | Issue snapshot and final revision, criterion evidence, required gates, review, attempt and usage records        | Draft with revision-bound outcomes, independent findings, failures, available usage and remaining approvals                   |

The table describes authored packages, not executable registration metadata.
The original [synthetic fixtures](../tests/fixtures/synthetic-plan.ts) associate
`qa` with the placeholder skill `inspect-change` and register no skill for
the `security-review` responsibility. Issue #42 leaves those fixtures unchanged
and adds a [separate catalog-backed configuration](foundational-sdlc-skills.md#implemented-local-catalog-and-selection).

These four are also original factory instructions under Apache-2.0, each with
a full copy of the root license:
[specification](../skills/specification/LICENSE),
[acceptance verification](../skills/acceptance-verification/LICENSE),
[security review](../skills/security-review/LICENSE) and
[delivery](../skills/delivery/LICENSE).

## Provenance and choices

- **Implementation:** Matt Pocock's [TDD](https://github.com/mattpocock/skills/blob/8497ce434abe59d36dc159ef47d46b4f84912c4f/skills/engineering/tdd/SKILL.md)
  informed small slices, tests at the public seam and independent expectations.
  Addy Osmani's [TDD](https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/test-driven-development/SKILL.md)
  and [simplification](https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/code-simplification/SKILL.md)
  informed observed red/green and cleanup under passing checks. Keep routine seam
  choices with the builder; use other evidence when a failing test would not be
  meaningful.
- **Independent review:** Pocock's [code review](https://github.com/mattpocock/skills/blob/8497ce434abe59d36dc159ef47d46b4f84912c4f/skills/engineering/code-review/SKILL.md)
  informed the separate requirements and quality lenses. Osmani's
  [code review and quality](https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/code-review-and-quality/SKILL.md)
  informed head-specific checks and tracing affected callers. One fresh reviewer
  can apply both lenses without delegation, source probes or corrections. The
  trusted caller owns evidence normalization and review governance.
- **Specification:** Pocock's [grilling](https://github.com/mattpocock/skills/blob/8497ce434abe59d36dc159ef47d46b4f84912c4f/skills/productivity/grilling/SKILL.md)
  and [to-spec](https://github.com/mattpocock/skills/blob/8497ce434abe59d36dc159ef47d46b4f84912c4f/skills/engineering/to-spec/SKILL.md)
  informed focused clarification and scope synthesis. Osmani's
  [spec-driven development](https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/spec-driven-development/SKILL.md)
  informed testable criteria and separating drafting from approval. Preserve
  the approved snapshot rather than adding trackers, publishing or build steps.
- **QA:** Osmani's [test-driven development](https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/test-driven-development/SKILL.md)
  and [browser testing](https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/browser-testing-with-devtools/SKILL.md)
  informed behavioral cases and observed-state evidence. Use them for an
  independent criterion-level verdict, not builder red/green or browser setup.
- **Security:** Osmani's [security and hardening](https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/security-and-hardening/SKILL.md)
  informed the risk and trust-boundary lenses. The factory's execution policy
  informs the separate runtime evidence and cleanup disposition. Report
  mitigations without implementing them or requiring tool or registry access.
- **Delivery:** Pocock's [PR drafting](https://github.com/mattpocock/skills/blob/8497ce434abe59d36dc159ef47d46b4f84912c4f/skills/engineering/pr/SKILL.md)
  and Osmani's [shipping and launch](https://github.com/addyosmani/agent-skills/blob/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/shipping-and-launch/SKILL.md)
  informed reviewer-facing evidence and the distinction between story criteria
  and standing gates. Preserve exact-head and historical evidence separately;
  no publication, deployment or merge workflow is part of this method.

These pinned sources credit ideas only; they are not runtime references or
adopted skills. No source text, snippets or assets were imported. The
[evaluation's source and license review](foundational-sdlc-skills.md#source-and-license-evidence)
records the upstream terms and caveats.

## Authoring pattern

1. Give each method a narrow activation description and a distinct output.
   Use the [pinned Agent Skills format](https://github.com/agentskills/agentskills/blob/83021e2be457a9b6679148719c1f6074f0ad975e/docs/specification.mdx):
   name matches directory, license travels with it, and version metadata is a
   string. Use the name as the stable intended ID, not as a version or path alias.
2. Name the necessary caller inputs, a short ordered method, observable evidence,
   and what to do when information or permission is missing. Keep project
   policy with the caller. Make the main instruction file sufficient on its own;
   add a local, directly linked reference only when it keeps uncommon detail out
   of the main path.
3. Record provenance and the reason for adaptations here, not in the runtime
   prompt. Keep starting artifacts and independent oracles in separate, inert
   [scenario descriptions](foundational-skill-scenarios.md).
4. Review changes by PR. The exact Git revision identifies the reviewed package
   bytes; pair it with the intended ID and version. Do not overwrite a released
   version: change the version in the PR when instructions or required
   references change, record why, and retain prior versions in Git history.

## Change and validation record

- **1.0.0, Issue #37:** initial implementation and independent review packages.
  Both use only `SKILL.md` and `LICENSE`; no scripts, auxiliary instructions,
  sibling dependencies, service commands or tool preapprovals.
- **Static inspection:** checked frontmatter against the pinned spec, including
  name/directory match, activation descriptions, string metadata and version.
  Compared both bundled licenses to the root license. Read both bodies on their
  own and against the four scenario oracles and repository boundaries.
  Full entrypoints (including frontmatter): implementation **57 lines /
  3,207 bytes**; code review **59 lines / 3,132 bytes**.
- **Limits:** static inspection does not establish skill selection, behavior,
  permission enforcement, effectiveness or interoperability. The four scenarios
  were not executed. Work on the other four skill families, integration, and any
  supervised trial requires separate approval.

## Issue #39 change and validation

- **1.0.0, Issue #39:** added four initial text-only packages, each with just
  `SKILL.md` and `LICENSE`, and eight inert scenario descriptions. Both Issue #37
  packages and their versions are unchanged.
- **Six-method static review:** specification defines what must be true;
  implementation delivers the change and builder evidence; code review checks
  the diff against requirements and engineering standards; QA observes
  criterion-level behavior; security assesses risk and boundary evidence;
  delivery summarizes the record without creating acceptance evidence. Review
  methods share revision and independence requirements, but their conclusions
  are not interchangeable. Compatible assignments can compose only under caller
  policy, without collapsing distinct evidence or mandatory specialist coverage.
- **Issue #39 package inspection:** checked names, descriptions, string metadata
  and bundled license bytes against the established conventions; inspected
  all six bodies and the scenario oracles for scope, standalone use, imports
  and permission boundaries. Entrypoint sizes, including frontmatter:
  specification **51 lines / 2,693 bytes**, acceptance verification
  **58 lines / 3,197 bytes**, security review **59 lines / 3,306 bytes** and
  delivery **52 lines / 2,825 bytes**.
- **Issue #39 limits:** structure and manual review are not behavioral proof.
  None of the twelve scenarios ran. No catalog, selection integration, runtime
  validation or interoperability claim follows from authoring. Catalog and
  synthetic selection validation require separate approval.

## Issue #61 — UI and UX review, 1.0.0

Original factory instructions derived from [Issue #61](https://github.com/djb123/agentic-software-factory/issues/61)
and the existing review conventions, with no third-party content. Each package
contains only its entrypoint and a copy of the repository Apache-2.0 license:
[UI](../skills/ui-review/LICENSE) and [UX](../skills/ux-review/LICENSE).

Both take a revision, task, criteria and available evidence. Keep them separate
because a visible focus indicator does not establish where focus moves:

- [UI review](../skills/ui-review/SKILL.md) compares supplied direction and
  rendered views, locating visual defects by region, state and viewport.
- [UX review](../skills/ux-review/SKILL.md) traces user actions and outcomes,
  distinguishing observed barriers from questions for human observation.

Catalog checks cover package identity, isolated selection and byte limits.
The four new [scenarios](foundational-skill-scenarios.md#ui-forced-colors-button-contrast)
are evaluator material, not executed trials or evidence of effectiveness.

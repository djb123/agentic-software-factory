# Foundational skill authoring record

[Issue #37](https://github.com/djb123/agentic-software-factory/issues/37) follows
the [Issue #35 evaluation](foundational-sdlc-skills.md). This record is for
maintainers. It is not a catalog, registration, or input to a skill.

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

These pinned sources credit ideas only; they are not runtime references or
adopted skills. The [evaluation's source and license review](foundational-sdlc-skills.md#source-and-license-evidence)
records the upstream terms and caveats.

## Pattern for the next packages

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

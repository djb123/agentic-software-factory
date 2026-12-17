import type { VersionedReference } from "../domain/contracts.js";

export interface FoundationalSkillEntry {
  readonly ref: VersionedReference;
  readonly packagePath: string;
  readonly skillSha256: string;
  readonly authoringIssue: number;
  readonly relevantResponsibilities: readonly string[];
  readonly contextNeeds: string;
  readonly evidence: string;
}

// Reviewed bytes of the full Apache-2.0 LICENSE bundled in each package.
export const foundationalLicenseSha256 =
  "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30";

// Caller-owned index. Context and evidence descriptions are informational only.
// The authoring record is docs/foundational-skill-authoring.md.
export const foundationalSkillIndex = [
  {
    ref: { id: "acceptance-verification", version: "1.0.0" },
    packagePath: "skills/acceptance-verification",
    skillSha256:
      "6198ebec2b3064d17c3ee4b0e8f2d6cfc089195cdd4408e4e4aacf97e0568ebb",
    authoringIssue: 39,
    relevantResponsibilities: ["qa"],
    contextNeeds:
      "Approved criteria, immutable candidate and authorized check evidence",
    evidence: "Independent result and check references per criterion",
  },
  {
    ref: { id: "code-review", version: "1.0.0" },
    packagePath: "skills/code-review",
    skillSha256:
      "19e895bbf79360708437f9a1d2dd69b7911b30208ce01c2d71e35f4269d68773",
    authoringIssue: 37,
    relevantResponsibilities: ["code-review"],
    contextNeeds:
      "Approved scope, immutable base and head, standards and checks",
    evidence:
      "Independent requirements and engineering findings at the reviewed head",
  },
  {
    ref: { id: "delivery", version: "1.0.0" },
    packagePath: "skills/delivery",
    skillSha256:
      "e46ed643e883ae08dd0b59ec7ee6e1218cfc963d581891b02d484a8d2de3bf58",
    authoringIssue: 39,
    relevantResponsibilities: [],
    contextNeeds:
      "Approved issue, final revision, evidence, findings and gate status",
    evidence: "Draft handoff with outstanding checks and approvals",
  },
  {
    ref: { id: "implementation", version: "1.0.0" },
    packagePath: "skills/implementation",
    skillSha256:
      "6579eedf089f928f2cc6867b22d2735972389d06070073ca4f317c4dae9cadb5",
    authoringIssue: 37,
    relevantResponsibilities: ["implement"],
    contextNeeds:
      "Approved scope and criteria, starting revision, standards and authorized checks",
    evidence: "Scoped change, regression and builder check evidence",
  },
  {
    ref: { id: "security-review", version: "1.0.0" },
    packagePath: "skills/security-review",
    skillSha256:
      "66007c9c44743927877678584730ef7c5a0f11d9fa9e16e95563ae2d0c0cc50d",
    authoringIssue: 39,
    relevantResponsibilities: ["security-review"],
    contextNeeds:
      "Exact revision or profile, boundary policy and authorized observations",
    evidence: "Independent security findings and unresolved boundary evidence",
  },
  {
    ref: { id: "specification", version: "1.0.0" },
    packagePath: "skills/specification",
    skillSha256:
      "c35108b17a36824c93180d15a52e91c64ae19e1d41195e29b83aaf62e39aadbd",
    authoringIssue: 39,
    relevantResponsibilities: [],
    contextNeeds:
      "Request or approved snapshot, current behavior and constraints",
    evidence: "Draft observable criteria and open scope decisions",
  },
  {
    ref: { id: "ui-review", version: "1.0.0" },
    packagePath: "skills/ui-review",
    skillSha256:
      "2abec15b3c44a4e129be788e697b299238ef5cc19780023a914f755e411e20a6",
    authoringIssue: 61,
    relevantResponsibilities: ["ui-review"],
    contextNeeds:
      "Revision, task, visual criteria, direction and views by state and viewport",
    evidence:
      "Visual findings by region, state and viewport with measurements and gaps",
  },
  {
    ref: { id: "ux-review", version: "1.0.0" },
    packagePath: "skills/ux-review",
    skillSha256:
      "bbcf7bd1e1579e40c8f8c15bbebe384e6379e95bd3282f8d5f3ccd21ec04a9df",
    authoringIssue: 61,
    relevantResponsibilities: ["ux-review"],
    contextNeeds:
      "Revision, user goal, criteria, task paths and interaction observations",
    evidence: "Step-level impact, recovery and remaining human observations",
  },
] as const satisfies readonly FoundationalSkillEntry[];

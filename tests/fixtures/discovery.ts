import type {
  DiscoveryIntake,
  DiscoveryLimits,
  DiscoveryPrompt,
  DiscoveryQuestion,
  DraftContent,
  TrustedDiscoveryBaseline,
} from "../../src/index.js";

export const fixtureLimits: DiscoveryLimits = {
  maxQuestions: 8,
  maxOptionsPerQuestion: 3,
  maxTextBytes: 512,
  maxContextBytes: 12_000,
  maxProposalAttempts: 6,
  maxDurationMs: 1000,
};

export const baseline: TrustedDiscoveryBaseline = {
  snapshot: {
    source: { system: "fixture", id: "42", revision: "r1" },
    targetId: "example/product",
    scopeIds: ["export"],
    criterionIds: ["AC-1", "AC-2", "AC-3"],
    approvalRef: "trusted-fixture-only",
  },
  retiredCriterionIds: ["AC-0"],
  content: {
    title: "Project export",
    outcome: "Project owners can save a copy.",
    scope: [{ id: "export", statement: "Export the project summary." }],
    exclusions: ["Do not export attachments."],
    criteria: [
      {
        id: "AC-1",
        scopeId: "export",
        requirementId: "format",
        statement: "Downloading a summary returns CSV.",
      },
      {
        id: "AC-2",
        scopeId: "export",
        requirementId: "access",
        statement: "Owners can download a summary.",
      },
      {
        id: "AC-3",
        scopeId: "export",
        requirementId: "empty",
        statement: "An empty project exports a placeholder row.",
      },
    ],
  },
};

export const access: DiscoveryQuestion = {
  id: "a-access",
  prompt: "Who may export the project summary?",
  reason: "Access changes who can download project data.",
  blocking: true,
  prerequisites: [],
  evidenceIds: ["existing", "size-assumption"],
  options: [
    {
      id: "owners",
      label: "Owners only",
      tradeoff: "Limits disclosure; members need to request a copy.",
    },
    {
      id: "members",
      label: "All project members",
      tradeoff: "Supports collaboration; more users can copy data.",
    },
  ],
  recommendation: {
    optionId: "owners",
    rationale: "Keep the existing access boundary.",
  },
};

export const fields: DiscoveryQuestion = {
  id: "b-fields",
  prompt: "Which fields may the chosen audience see?",
  reason: "Export fields determine what users can recover.",
  blocking: true,
  prerequisites: [access.id],
  evidenceIds: ["existing"],
  options: [
    {
      id: "summary",
      label: "Summary fields",
      tradeoff: "No member details; less useful for auditing.",
    },
  ],
  recommendation: {
    optionId: "summary",
    rationale: "Stay inside the project summary.",
  },
};

export const refreshedFields: DiscoveryPrompt = {
  prompt: "Which summary fields may all members download?",
  reason: "Member-wide exports need a narrower field selection.",
  evidenceIds: ["existing"],
  options: [
    {
      id: "totals",
      label: "Totals only",
      tradeoff: "No names; members cannot inspect individual entries.",
    },
  ],
  recommendation: {
    optionId: "totals",
    rationale: "Keep member details out of shared files.",
  },
};

export const empty: DiscoveryQuestion = {
  id: "c-empty",
  prompt: "What should an empty export contain?",
  reason: "The selected fields determine the empty CSV shape.",
  blocking: true,
  prerequisites: [fields.id],
  evidenceIds: [],
  options: [],
};

export const name: DiscoveryQuestion = {
  id: "d-name",
  prompt: "Keep the existing CSV name?",
  reason: "Some projects identify the file by name.",
  blocking: true,
  prerequisites: [],
  evidenceIds: ["existing"],
  options: [],
};

export function discoveryIntake(kind: "issue" | "idea"): DiscoveryIntake {
  return {
    schemaVersion: 1,
    sessionId: "simulation-" + kind,
    targetId: baseline.snapshot.targetId,
    origin:
      kind === "idea"
        ? { kind, request: { id: "summary-export", version: "v1" } }
        : { kind, source: { ...baseline.snapshot.source, revision: "r2" } },
    request: "Make the project summary available as a downloadable CSV.",
    evidence: [
      {
        id: "existing",
        kind: "observed-fact",
        statement: "The summary already calculates project totals.",
        reference: { id: "summary-fixture", version: "v1" },
        blocking: false,
      },
      {
        id: "size-assumption",
        kind: "assumption",
        statement: "Most summaries are small.",
        blocking: false,
      },
      {
        id: "source-note",
        kind: "source-claim",
        statement: "The request suggests reusing the filename.",
        reference: { id: "request", version: "v1" },
        blocking: false,
      },
    ],
    questions: [empty, name, fields, access],
  };
}

// Synthetic output of the specification 1.0.0 handoff; no skill is executed.
export const draftContent: DraftContent = {
  ...baseline.content,
  outcome: "Project members can download a CSV copy of the project summary.",
  scope: [
    {
      id: "export",
      statement:
        "Export summary totals as CSV for project members, including empty projects.",
    },
  ],
  criteria: [
    {
      ...baseline.content.criteria[0]!,
      evidenceIds: ["existing"],
      decisionIds: [],
    },
    {
      ...baseline.content.criteria[1]!,
      statement: "Any project member can download a project summary.",
      evidenceIds: [],
      decisionIds: [access.id],
    },
    {
      ...baseline.content.criteria[2]!,
      statement:
        "Downloading the summary for an empty project returns a CSV containing only the header row.",
      evidenceIds: [],
      decisionIds: [empty.id],
    },
    {
      id: "AC-4",
      scopeId: "export",
      requirementId: "fields",
      statement: "A member download includes project totals but no names.",
      evidenceIds: [],
      decisionIds: [access.id, fields.id],
    },
    {
      id: "AC-5",
      scopeId: "export",
      requirementId: "filename",
      statement: "A downloaded project summary is named summary.csv.",
      evidenceIds: [],
      decisionIds: [name.id],
    },
  ],
};

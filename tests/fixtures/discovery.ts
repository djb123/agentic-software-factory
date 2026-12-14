import type { DiscoveryLimits, DraftContent } from "../../src/index.js";
import {
  access,
  baseline,
  empty,
  fields,
  name,
} from "../../src/discovery/fixtures/summary-export.js";
export * from "../../src/discovery/fixtures/summary-export.js";

export const fixtureLimits: DiscoveryLimits = {
  maxQuestions: 8,
  maxOptionsPerQuestion: 3,
  maxTextBytes: 512,
  maxContextBytes: 12_000,
  maxProposalAttempts: 6,
  maxDurationMs: 1000,
};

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

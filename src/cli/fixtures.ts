import type {
  DiscoveryLimits,
  DiscoveryPrompt,
  DiscoveryView,
  DraftContent,
} from "../discovery/contracts.js";
import {
  access,
  baseline,
  discoveryIntake,
  empty,
  fields,
  name,
  refreshedFields,
} from "../discovery/fixtures/summary-export.js";
import {
  createSyntheticIssueFixture,
  issueContent,
} from "../discovery/synthetic-issue.js";

export const fixtures = ["idea", "42", "42@r1"] as const;
export type FixtureId = (typeof fixtures)[number];
export const sessionLimits: DiscoveryLimits = {
  maxQuestions: 8,
  maxOptionsPerQuestion: 3,
  maxTextBytes: 1024,
  maxContextBytes: 16_000,
  maxProposalAttempts: 8,
  maxDurationMs: 300_000,
};

export function scenario(id: FixtureId, sessionId?: string) {
  const complete = id === "42@r1";
  const initial = discoveryIntake(id === "idea" ? "idea" : "issue");
  const intake = {
    ...initial,
    ...(sessionId ? { sessionId } : {}),
    ...(complete
      ? {
          origin: { kind: "issue" as const, source: baseline.snapshot.source },
          request: baseline.content.outcome,
          questions: [],
        }
      : {}),
  };
  const { targetId, origin, request, evidence } = intake;
  const seed =
    origin.kind === "issue"
      ? {
          ...issueContent(
            complete
              ? baseline.content
              : {
                  ...baseline.content,
                  outcome: request,
                  criteria: baseline.content.criteria.slice(0, 1),
                },
          ),
          targetId,
          source: origin.source,
        }
      : null;
  return {
    intake,
    baseline: id === "idea" ? null : baseline,
    adapter: createSyntheticIssueFixture(
      { targetId, origin, request, evidence },
      seed,
    ).adapter,
    propose: fixtureResponse,
  };
}

function choice(view: DiscoveryView, id: string) {
  const decision = view.decisions.find(({ question }) => question.id === id);
  if (decision?.status.kind !== "answered") return "unresolved";
  const { answer } = decision.status;
  return answer.kind === "text"
    ? answer.text
    : (decision.question.options.find(({ id }) => id === answer.optionId)
        ?.label ?? answer.optionId);
}

// Built-in example, not natural-language interpretation or specification work.
export function fixtureResponse(
  view: DiscoveryView,
): DiscoveryPrompt | DraftContent {
  if (view.pending?.kind === "refresh") {
    const question =
      view.pending.questionId === fields.id
        ? choice(view, access.id) === "All project members"
          ? refreshedFields
          : fields
        : empty;
    const { prompt, reason, evidenceIds, options, recommendation } = question;
    return {
      prompt,
      reason,
      evidenceIds,
      options,
      ...(recommendation ? { recommendation } : {}),
    };
  }

  const scopeId = "export";
  return {
    title: baseline.content.title,
    outcome:
      "Download the project summary as CSV under the reviewed fixture decisions.",
    scope: [
      {
        id: scopeId,
        statement:
          "Export the summary using the selected CSV download behavior.",
      },
    ],
    exclusions: baseline.content.exclusions,
    criteria: [
      {
        id: "AC-1",
        scopeId,
        requirementId: "format",
        statement: "Downloading a summary returns CSV.",
        evidenceIds: ["existing"],
        decisionIds: [],
      },
      ...[
        {
          id: "AC-2",
          requirementId: "access",
          label: "Who can download",
          questionId: access.id,
        },
        {
          id: "AC-3",
          requirementId: "empty",
          label: "CSV for an empty project",
          questionId: empty.id,
        },
        {
          id: "AC-4",
          requirementId: "fields",
          label: "Fields included in a download",
          questionId: fields.id,
        },
        {
          id: "AC-5",
          requirementId: "filename",
          label: "Downloaded filename",
          questionId: name.id,
        },
      ].map(({ id, requirementId, label, questionId }) => ({
        id,
        scopeId,
        requirementId,
        statement: `${label}: ${choice(view, questionId)}`,
        evidenceIds: [],
        decisionIds:
          questionId === fields.id ? [access.id, fields.id] : [questionId],
      })),
    ],
  };
}

import { isDeepStrictEqual } from "node:util";
import type { WorkItemSnapshot } from "../domain/contracts.js";
import { checkBudget } from "./boundary.js";
import { discoveryLimitCeilings } from "./contracts.js";
import type { DiscoveryIntake, SpecificationContent } from "./contracts.js";

export type SyntheticReviewBasis = Pick<
  DiscoveryIntake,
  "targetId" | "origin" | "request" | "evidence"
>;

export interface SyntheticIssueContent {
  readonly title: string;
  readonly body: string;
  readonly scopeIds: readonly string[];
  readonly criterionIds: readonly string[];
}

/** The exact serialization used for review and for seeding approved fixtures. */
export function issueContent(
  content: SpecificationContent,
): SyntheticIssueContent {
  const scope = content.scope.map(({ id, statement }) => ({ id, statement }));
  const criteria = content.criteria.map(
    ({ id, scopeId, requirementId, statement }) => ({
      id,
      scopeId,
      requirementId,
      statement,
    }),
  );
  return {
    title: content.title,
    body: JSON.stringify(
      {
        outcome: content.outcome,
        scope,
        exclusions: content.exclusions,
        criteria,
      },
      null,
      2,
    ),
    scopeIds: scope.map(({ id }) => id),
    criterionIds: criteria.map(({ id }) => id),
  };
}

export interface SyntheticIssue extends SyntheticIssueContent {
  readonly targetId: string;
  readonly source: WorkItemSnapshot["source"];
}

export interface SyntheticIssueWrite {
  readonly operation: "create" | "update";
  readonly basis: SyntheticReviewBasis;
  readonly issue: SyntheticIssueContent;
}

// The rendered body comes from bounded discovery data, but is one string with
// JSON framing, indentation and escapes. Meter the complete fixture response.
export const syntheticIssueLimits = Object.freeze({
  ...discoveryLimitCeilings,
  maxTextBytes: 4 * discoveryLimitCeilings.maxContextBytes,
  maxContextBytes: 8 * discoveryLimitCeilings.maxContextBytes,
});

/** Synchronous, trusted fixture only. Observations are checked before use. */
export interface SyntheticIssueAdapter {
  readBasis(): unknown;
  write(request: SyntheticIssueWrite): unknown;
  readIssue(targetId: string, issueId: string): unknown;
}

/** Single-target fixture with at most one issue and no I/O. */
export function createSyntheticIssueFixture(
  initialBasis: SyntheticReviewBasis,
  initialIssue: SyntheticIssue | null = null,
) {
  function copyInputs(basis: SyntheticReviewBasis) {
    if (checkBudget(basis, discoveryLimitCeilings))
      throw new Error("invalid-fixture-basis");
    return structuredClone(basis);
  }

  function copyContent(content: SyntheticIssueContent) {
    if (checkBudget(content, syntheticIssueLimits))
      throw new Error("invalid-fixture-issue");
    return structuredClone(content);
  }

  let basis = copyInputs(initialBasis);
  if (checkBudget(initialIssue, syntheticIssueLimits))
    throw new Error("invalid-fixture-issue");
  let issue = structuredClone(initialIssue);
  const seedRevision = issue?.source.revision;
  let revision = 0;

  function readBasis(): SyntheticReviewBasis | null {
    const { origin } = basis;
    if (origin.kind === "idea") return structuredClone(basis);
    if (
      !issue ||
      issue.targetId !== basis.targetId ||
      issue.source.id !== origin.source.id ||
      issue.source.system !== origin.source.system
    )
      return null;
    return structuredClone({
      ...basis,
      origin: { kind: "issue", source: issue.source },
    });
  }

  function nextRevision() {
    revision++;
    // The seed may already use a fixture revision. Never reuse that stamp.
    if (seedRevision === `fixture-r${revision}`) revision++;
    return `fixture-r${revision}`;
  }

  const adapter: SyntheticIssueAdapter = {
    readBasis,
    readIssue(targetId, issueId) {
      return issue?.targetId === targetId && issue.source.id === issueId
        ? structuredClone(issue)
        : null;
    },
    write(request) {
      // Compare inside the simulated mutation, not in the owner's preflight.
      const { origin, targetId } = request.basis;
      if (
        !isDeepStrictEqual(readBasis(), request.basis) ||
        (request.operation === "create"
          ? origin.kind !== "idea" || issue !== null
          : origin.kind !== "issue" || issue === null)
      ) {
        return { status: "conflict" };
      }
      const content = copyContent(request.issue);
      const source = {
        system: "fixture",
        id: issue?.source.id ?? "created-1",
        revision: nextRevision(),
      };
      issue = { ...content, targetId, source };
      return { status: "written", targetId, source: structuredClone(source) };
    },
  };

  return {
    adapter,
    replaceBasis(next: SyntheticReviewBasis) {
      basis = copyInputs(next);
    },
    editIssue(content: SyntheticIssueContent) {
      if (!issue) throw new Error("missing-fixture-issue");
      issue = {
        ...copyContent(content),
        targetId: issue.targetId,
        source: { ...issue.source, revision: nextRevision() },
      };
    },
  };
}

import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { hasFields, isId } from "../domain/boundary.js";
import type { WorkItemSnapshot } from "../domain/contracts.js";
import { checkBudget } from "./boundary.js";
import { discoveryLimitCeilings } from "./contracts.js";
import type { DiscoveryView, SpecificationContent } from "./contracts.js";
import { openDiscoverySession } from "./session.js";
import { changesById } from "./specification.js";
import { syntheticIssueLimits } from "./synthetic-issue.js";
import type {
  SyntheticIssueAdapter,
  SyntheticIssueContent,
  SyntheticReviewBasis,
} from "./synthetic-issue.js";

function freeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function issueContent(content: SpecificationContent): SyntheticIssueContent {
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

function basisOf({
  expected,
  request,
  evidence,
}: DiscoveryView): SyntheticReviewBasis {
  const { targetId, origin } = expected;
  return { targetId, origin, request, evidence };
}

function buildPreview(
  view: DiscoveryView,
  basis: SyntheticReviewBasis,
  content: SpecificationContent,
  operation: "create" | "update" | "verify",
) {
  const { expected, draft, decisions, baseline } = view;
  return freeze({
    simulation: true,
    operation,
    expected,
    basis,
    draft,
    issue: issueContent(content),
    baseline,
    decisions,
    scopeChanges:
      draft?.scopeChanges ?? changesById(content.scope, content.scope),
    criterionChanges:
      draft?.criterionChanges ??
      changesById(content.criteria, content.criteria),
  } as const);
}

export type SyntheticReviewPreview = ReturnType<typeof buildPreview>;

const actions = {
  "review-unavailable":
    "Resolve discovery blockers and prepare a current preview.",
  "preview-mismatch": "Review the exact current preview from this owner.",
  "source-changed":
    "Refresh the authoritative source and evidence in a new session.",
  "source-unavailable":
    "Restore the authoritative fixture read before proceeding.",
  "not-synthetic": "Use a synthetic fixture issue.",
  "wrong-operation": "Use the operation shown on the current preview.",
  "content-approval-required":
    "Record separate explicit content approval for this preview.",
  "publication-authorization-required":
    "Record separate explicit publication authorization for this preview.",
  "already-recorded": "Use the existing record for this preview.",
  "write-conflict":
    "The fixture did not write. Refresh the source and review again.",
  "reconciliation-required":
    "Stop for human reconciliation. Do not retry or infer an issue identity.",
  "already-published": "This owner already completed publication.",
  "baseline-mismatch": "Verify the exact approved issue or review a new draft.",
} as const;

function blocked(code: keyof typeof actions) {
  return { ok: false, blocker: { code, nextAction: actions[code] } } as const;
}

function success<T>(value: T) {
  return { ok: true, value } as const;
}

function receiptSource(receipt: unknown, preview: SyntheticReviewPreview) {
  if (
    !hasFields(receipt, ["status", "targetId", "source"]) ||
    receipt.status !== "written" ||
    receipt.targetId !== preview.basis.targetId ||
    !hasFields(receipt.source, ["system", "id", "revision"])
  )
    return null;
  const { system, id, revision } = receipt.source;
  if (system !== "fixture" || !isId(id) || !isId(revision)) return null;
  const { origin } = preview.basis;
  if (
    origin.kind === "issue" &&
    (id !== origin.source.id || revision === origin.source.revision)
  )
    return null;
  return { system, id, revision };
}

function handoff(workItem: WorkItemSnapshot) {
  return success(freeze({ simulation: true as const, workItem }));
}

/** Only the trusted single fixture caller receives and invokes the review API. */
export function openSyntheticPublication(
  rawIntake: unknown,
  rawLimits: unknown,
  adapter: SyntheticIssueAdapter,
  trustedBaseline: unknown = null,
) {
  const opened = openDiscoverySession(rawIntake, rawLimits, trustedBaseline);
  if (!opened.ok) return opened;
  const { session } = opened;

  let current: SyntheticReviewPreview | null = null;
  let approval: {
    readonly simulation: true;
    readonly kind: "content-approval";
  } | null = null;
  let authorization: {
    readonly simulation: true;
    readonly kind: "publication-authorization";
  } | null = null;
  let sourceChanged = false;
  let writeState:
    | "unused"
    | "write-conflict"
    | "reconciliation-required"
    | "already-published" = "unused";

  function reviewProblem(view: DiscoveryView) {
    if (writeState !== "unused") return blocked(writeState);
    if (sourceChanged) return blocked("source-changed");
    if (view.blockers[0])
      return { ok: false, blocker: view.blockers[0] } as const;
    if (view.review !== "content-review" && view.review !== "existing-baseline")
      return blocked("review-unavailable");
    if (
      view.expected.origin.kind === "issue" &&
      view.expected.origin.source.system !== "fixture"
    )
      return blocked("not-synthetic");
    return null;
  }

  function basisProblem(expected: SyntheticReviewBasis) {
    try {
      const observed = adapter.readBasis();
      if (checkBudget(observed, discoveryLimitCeilings) || observed === null)
        return blocked("source-unavailable");
      if (isDeepStrictEqual(observed, expected)) return null;
      sourceChanged = true;
      return blocked("source-changed");
    } catch {
      return blocked("source-unavailable");
    }
  }

  function check(preview: unknown, elapsedMs: number) {
    const view = session.read(elapsedMs);
    const problem = reviewProblem(view);
    if (problem) return problem;
    if (
      !current ||
      preview !== current ||
      !isDeepStrictEqual(view.expected, current.expected)
    ) {
      return blocked("preview-mismatch");
    }
    return basisProblem(current.basis) ?? success(current);
  }

  function matchesIssue(
    preview: SyntheticReviewPreview,
    source: WorkItemSnapshot["source"],
  ) {
    const { targetId } = preview.basis;
    try {
      const observed = adapter.readIssue(targetId, source.id);
      return (
        !checkBudget(observed, syntheticIssueLimits) &&
        isDeepStrictEqual(observed, { ...preview.issue, source, targetId })
      );
    } catch {
      return false;
    }
  }

  const review = {
    prepareReview(elapsedMs: number) {
      const view = session.read(elapsedMs);
      const problem = reviewProblem(view);
      if (problem) return problem;
      const basis = basisOf(view);
      const stale = basisProblem(basis);
      if (stale) return stale;
      if (current && isDeepStrictEqual(current.expected, view.expected))
        return success(current);

      if (view.review === "existing-baseline" && view.baseline) {
        current = buildPreview(view, basis, view.baseline.content, "verify");
      } else if (view.draft) {
        const operation = basis.origin.kind === "idea" ? "create" : "update";
        current = buildPreview(view, basis, view.draft.content, operation);
      } else {
        return blocked("review-unavailable");
      }
      approval = null;
      authorization = null;
      return success(current);
    },

    approveContent(preview: unknown, elapsedMs: number) {
      const checked = check(preview, elapsedMs);
      if (!checked.ok) return checked;
      if (checked.value.operation === "verify")
        return blocked("wrong-operation");
      if (approval) return blocked("already-recorded");
      approval = Object.freeze({ simulation: true, kind: "content-approval" });
      return success(approval);
    },

    authorizePublication(
      preview: unknown,
      contentApproval: unknown,
      elapsedMs: number,
    ) {
      const checked = check(preview, elapsedMs);
      if (!checked.ok) return checked;
      if (checked.value.operation === "verify")
        return blocked("wrong-operation");
      if (!approval || contentApproval !== approval)
        return blocked("content-approval-required");
      if (authorization) return blocked("already-recorded");
      authorization = Object.freeze({
        simulation: true,
        kind: "publication-authorization",
      });
      return success(authorization);
    },

    publish(
      preview: unknown,
      publicationAuthorization: unknown,
      elapsedMs: number,
    ) {
      const checked = check(preview, elapsedMs);
      if (!checked.ok) return checked;
      const exact = checked.value;
      if (exact.operation === "verify") return blocked("wrong-operation");
      if (!authorization || publicationAuthorization !== authorization)
        return blocked("publication-authorization-required");

      authorization = null;
      // Consume authority before invoking the writer, even when the outcome
      // cannot be established. This owner never issues another write.
      writeState = "reconciliation-required";
      let source: ReturnType<typeof receiptSource>;
      try {
        const receipt = adapter.write({
          operation: exact.operation,
          basis: exact.basis,
          issue: exact.issue,
        });
        if (checkBudget(receipt, discoveryLimitCeilings))
          return blocked(writeState);
        if (hasFields(receipt, ["status"]) && receipt.status === "conflict") {
          writeState = "write-conflict";
          return blocked(writeState);
        }
        source = receiptSource(receipt, exact);
      } catch {
        return blocked(writeState);
      }
      if (!source || !matchesIssue(exact, source)) return blocked(writeState);

      const { targetId } = exact.basis;
      const { scopeIds, criterionIds } = exact.issue;
      const reference = createHash("sha256")
        .update(
          JSON.stringify([
            exact.expected.sessionId,
            targetId,
            source,
            exact.issue,
          ]),
        )
        .digest("hex");
      writeState = "already-published";
      return handoff({
        source,
        targetId,
        scopeIds,
        criterionIds,
        approvalRef: "fixture:" + reference,
      });
    },

    verifyBaseline(preview: unknown, elapsedMs: number) {
      const checked = check(preview, elapsedMs);
      if (!checked.ok) return checked;
      const exact = checked.value;
      if (exact.operation !== "verify" || !exact.baseline)
        return blocked("wrong-operation");
      const { snapshot } = exact.baseline;
      if (!matchesIssue(exact, snapshot.source))
        return blocked("baseline-mismatch");
      return handoff(snapshot);
    },
  };

  return { ok: true as const, session: Object.freeze(session), review };
}

import { untimed, type SimulationPolicy } from "../discovery/policy.js";
import { isDeepStrictEqual } from "node:util";
import { isNonnegativeInteger } from "../domain/boundary.js";
import {
  checkBudget,
  citesKnownEvidence,
  isBaseline,
  isCommand,
  isDiscoveryLimits,
  isDraft,
  isIntake,
  isPrompt,
  proposalResponseExpected,
} from "./boundary.js";
import { discoveryActions } from "./contracts.js";
import type {
  DecisionStatus,
  DiscoveryBlocker,
  DiscoveryBlockerCode,
  DiscoveryCommandResult,
  DiscoveryDecision,
  DiscoveryDraft,
  DiscoveryProposal,
  DiscoveryQuestion,
  DiscoveryRevision,
  DiscoverySession,
  DiscoveryView,
} from "./contracts.js";
import { assessDraft, initialCriterionIdentities } from "./specification.js";

function blocker(code: DiscoveryBlockerCode): DiscoveryBlocker {
  return { code, nextAction: discoveryActions[code] };
}

function failure(code: DiscoveryBlockerCode) {
  return { ok: false, blocker: blocker(code) } as const;
}

export function dependentIds(
  decisions: readonly DiscoveryDecision[],
  root: string,
) {
  const affected = new Set([root]);
  for (const prerequisite of affected) {
    for (const { question } of decisions) {
      if (question.prerequisites.includes(prerequisite))
        affected.add(question.id);
    }
  }
  affected.delete(root);
  return affected;
}

export function openDiscoverySession(
  rawIntake: unknown,
  rawLimits: unknown,
  trustedBaseline: unknown = null,
  policy?: SimulationPolicy,
):
  | { readonly ok: true; readonly session: DiscoverySession }
  | ReturnType<typeof failure> {
  const desktop = untimed(policy);
  if (!isDiscoveryLimits(rawLimits)) return failure("invalid-limits");
  const limits = structuredClone(rawLimits);
  const intakeBudget = checkBudget(rawIntake, limits);
  if (intakeBudget || !isIntake(rawIntake, limits)) {
    return failure(
      intakeBudget === "context-limit" ? intakeBudget : "invalid-intake",
    );
  }
  if (trustedBaseline !== null) {
    const baselineBudget = checkBudget(trustedBaseline, limits);
    if (baselineBudget || !isBaseline(trustedBaseline)) {
      return failure(
        baselineBudget === "context-limit"
          ? baselineBudget
          : "invalid-baseline",
      );
    }
    const { origin, targetId } = rawIntake;
    const snapshot = trustedBaseline.snapshot;
    if (
      origin.kind !== "issue" ||
      targetId !== snapshot.targetId ||
      origin.source.system !== snapshot.source.system ||
      origin.source.id !== snapshot.source.id
    ) {
      return failure("invalid-baseline");
    }
  }

  const { questions, ...intake } = structuredClone(rawIntake);
  const baseline = structuredClone(trustedBaseline);
  const { sessionId, targetId, origin, request, evidence } = intake;
  const exactBaseline =
    baseline !== null &&
    origin.kind === "issue" &&
    origin.source.revision === baseline.snapshot.source.revision;
  const missingEvidence = evidence.some((item) => item.blocking);
  const directReview =
    exactBaseline &&
    !missingEvidence &&
    !questions.some((question) => question.blocking);

  let decisions: readonly DiscoveryDecision[] = questions
    .toSorted((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((question) => ({ question, status: { kind: "unanswered" } }));
  let identities: ReadonlyMap<string, string | null> =
    initialCriterionIdentities(baseline);
  let draft: DiscoveryDraft | null = null;
  let pending: DiscoveryProposal | null = null;
  let proposalProblem: DiscoveryBlockerCode | null = null;
  let attemptsUsed = 0;
  let revision = 0;
  let cancelled = false;
  let elapsed = 0;

  function stateFits(
    nextDecisions = decisions,
    nextDraft = draft,
    nextIdentities = identities,
  ) {
    return (
      checkBudget(
        {
          intake,
          baseline,
          decisions: nextDecisions,
          draft: nextDraft,
          reservedIds: [...nextIdentities],
        },
        limits,
      ) === null
    );
  }

  if (!stateFits()) return failure("context-limit");

  function currentRevision(): DiscoveryRevision {
    return { sessionId, targetId, origin, revision };
  }

  function advanceTime(value: number): DiscoveryBlockerCode | null {
    if (!isNonnegativeInteger(value) || value < elapsed) return "invalid-time";
    elapsed = value;
    return !desktop && elapsed > limits.maxDurationMs ? "time-limit" : null;
  }

  function prerequisitesMet(question: DiscoveryQuestion) {
    return question.prerequisites.every((id) =>
      decisions.some(
        (entry) => entry.question.id === id && entry.status.kind === "answered",
      ),
    );
  }

  function focus(question: DiscoveryQuestion) {
    return {
      ...question,
      evidence: evidence.filter((item) =>
        question.evidenceIds.includes(item.id),
      ),
    };
  }

  function canReviewBaseline() {
    return directReview && revision === 0;
  }

  function view(timeProblem: DiscoveryBlockerCode | null): DiscoveryView {
    const codes = new Set<DiscoveryBlockerCode>();
    const material = decisions.filter(
      ({ question, status }) => question.blocking && status.kind !== "answered",
    );
    if (cancelled) codes.add("cancelled");
    else if (timeProblem) codes.add(timeProblem);
    else {
      if (missingEvidence) codes.add("missing-material-evidence");
      for (const { status } of material) {
        if (status.kind === "deferred") codes.add("deferred-decision");
        else if (status.kind === "reconsider")
          codes.add("needs-reconsideration");
        else codes.add("unresolved-decision");
      }
      if (draft?.provisionalCriterionIds.length)
        codes.add("provisional-criterion");
      if (draft?.content.criteria.length === 0) codes.add("missing-criteria");
      if (draft && pending) codes.add("proposal-pending");
      if (proposalProblem) codes.add(proposalProblem);
      if (
        !draft &&
        !pending &&
        !canReviewBaseline() &&
        attemptsUsed === limits.maxProposalAttempts
      ) {
        codes.add("attempt-limit");
      }
    }

    const next =
      cancelled || timeProblem || proposalProblem || codes.has("attempt-limit")
        ? undefined
        : material.find(
            ({ question, status }) =>
              status.kind === "unanswered" && prerequisitesMet(question),
          );

    let review: DiscoveryView["review"] = "needs-draft";
    if (cancelled) review = "cancelled";
    else if (codes.size > 0) review = "incomplete";
    else if (canReviewBaseline()) review = "existing-baseline";
    else if (draft) review = "content-review";

    return structuredClone({
      simulation: true,
      expected: currentRevision(),
      request,
      evidence,
      baseline,
      decisions,
      nextQuestion: next ? focus(next.question) : null,
      blockers: [...codes].map(blocker),
      attemptsUsed,
      pending: cancelled || timeProblem ? null : pending,
      draft,
      review,
    });
  }

  function success(
    discussion?: DiscoveryView["nextQuestion"],
  ): DiscoveryCommandResult {
    return discussion
      ? { ok: true, view: view(null), discussion: structuredClone(discussion) }
      : { ok: true, view: view(null) };
  }

  function replaceInputs(nextDecisions: readonly DiscoveryDecision[]) {
    decisions = nextDecisions;
    draft = null;
    pending = null;
    proposalProblem = null;
    revision++;
  }

  function rejectProposal(problem: "context-limit" | "invalid-proposal") {
    pending = null;
    proposalProblem = problem;
    revision++;
    return failure(problem);
  }

  const session: DiscoverySession = {
    read(elapsedMs) {
      return view(advanceTime(elapsedMs));
    },

    dispatch(rawCommand, elapsedMs) {
      if (cancelled) return failure("cancelled");
      const timeProblem = advanceTime(elapsedMs);
      if (timeProblem === "invalid-time") return failure(timeProblem);
      const responseExpected = proposalResponseExpected(rawCommand, limits);
      if (responseExpected) {
        if (!isDeepStrictEqual(responseExpected, currentRevision()))
          return failure("stale-revision");
        if (timeProblem) return failure(timeProblem);
        if (!pending) return failure("no-proposal");
      }
      const budgetProblem = checkBudget(rawCommand, limits);
      if (budgetProblem || !isCommand(rawCommand)) {
        if (responseExpected) {
          return rejectProposal(
            budgetProblem === "context-limit"
              ? budgetProblem
              : "invalid-proposal",
          );
        }
        return failure(
          budgetProblem === "context-limit" ? budgetProblem : "invalid-command",
        );
      }
      const command = structuredClone(rawCommand);
      if (!isDeepStrictEqual(command.expected, currentRevision()))
        return failure("stale-revision");

      if (command.type === "cancel") {
        cancelled = true;
        revision++;
        pending = null;
        draft = null;
        return success();
      }
      if (timeProblem) return failure(timeProblem);

      if (command.type === "begin-proposal") {
        if (pending) return failure("proposal-pending");
        if (command.proposal.kind === "draft" && canReviewBaseline()) {
          return failure("already-approved-review");
        }
        if (attemptsUsed === limits.maxProposalAttempts)
          return failure("attempt-limit");
        if (command.proposal.kind === "refresh") {
          const { questionId } = command.proposal;
          const item = decisions.find(
            ({ question }) => question.id === questionId,
          );
          if (
            item?.status.kind !== "reconsider" ||
            !prerequisitesMet(item.question)
          ) {
            return failure("unavailable-question");
          }
        }

        pending = command.proposal;
        attemptsUsed++;
        revision++;
        return success();
      }

      if (command.type === "submit-proposal") {
        if (!pending) return failure("no-proposal");
        const payload = command.payload;

        if (pending.kind === "refresh") {
          if (
            !isPrompt(payload, limits) ||
            !citesKnownEvidence(payload, evidence)
          ) {
            return rejectProposal("invalid-proposal");
          }
          const { questionId } = pending;
          const next = decisions.map((item): DiscoveryDecision => {
            if (item.question.id !== questionId) return item;
            const { id, blocking, prerequisites } = item.question;
            return {
              question: { id, blocking, prerequisites, ...payload },
              status: { kind: "unanswered" },
            };
          });
          if (!stateFits(next, null)) return rejectProposal("context-limit");
          replaceInputs(next);
        } else {
          if (!isDraft(payload)) return rejectProposal("invalid-proposal");
          const assessed = assessDraft(
            payload,
            baseline,
            evidence,
            decisions,
            identities,
          );
          if (!assessed) return rejectProposal("invalid-proposal");
          const nextDraft: DiscoveryDraft =
            draft && isDeepStrictEqual(draft.content, payload)
              ? draft
              : {
                  simulation: true,
                  revision: revision + 1,
                  basis: currentRevision(),
                  ...assessed.draft,
                };
          if (!stateFits(decisions, nextDraft, assessed.identities))
            return rejectProposal("context-limit");
          draft = nextDraft;
          identities = assessed.identities;
          pending = null;
          proposalProblem = null;
          revision++;
        }
        return success();
      }

      const item = decisions.find(
        ({ question }) => question.id === command.questionId,
      );
      if (
        !item ||
        item.status.kind === "reconsider" ||
        !prerequisitesMet(item.question)
      ) {
        return failure("unavailable-question");
      }
      if (command.type === "discuss") return success(focus(item.question));

      let status: DecisionStatus = { kind: "unanswered" };
      if (command.type === "answer") {
        const answer = command.answer;
        if (
          answer.kind === "option" &&
          !item.question.options.some(({ id }) => id === answer.optionId)
        ) {
          return failure("invalid-command");
        }
        status = { kind: "answered", answer };
      } else if (command.type === "defer") {
        status =
          command.reason === undefined
            ? { kind: "deferred" }
            : { kind: "deferred", reason: command.reason };
      }
      if (isDeepStrictEqual(status, item.status)) return success();

      // An initial answer unlocks untouched prompts. Replacing an effective
      // answer makes all downstream reasoning stale, not just the answers.
      const affected =
        item.status.kind === "answered"
          ? dependentIds(decisions, item.question.id)
          : new Set<string>();
      const next = decisions.map((entry): DiscoveryDecision => {
        if (entry === item) return { question: entry.question, status };
        if (affected.has(entry.question.id))
          return { question: entry.question, status: { kind: "reconsider" } };
        return entry;
      });
      if (!stateFits(next, null)) return failure("context-limit");
      replaceInputs(next);
      return success();
    },
  };
  return { ok: true, session };
}

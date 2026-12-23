import type { DiscoveryView } from "./contracts.js";
export function sessionStatus(view: DiscoveryView) {
  return {
    expected: view.expected,
    nextQuestion: view.nextQuestion,
    decisions: view.decisions.map(({ question, status }) => ({
      id: question.id,
      status: status.kind,
      prerequisites: question.prerequisites,
    })),
    blockers: view.blockers,
    review: view.review,
    pending: view.pending,
    attemptsUsed: view.attemptsUsed,
    draftRevision: view.draft?.revision ?? null,
  };
}

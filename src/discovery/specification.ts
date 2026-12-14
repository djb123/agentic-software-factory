import { isDeepStrictEqual } from "node:util";
import type {
  DiscoveryDecision,
  DiscoveryDraft,
  DiscoveryEvidence,
  DraftContent,
  SpecificationCriterion,
  TrustedDiscoveryBaseline,
} from "./contracts.js";

export function changesById<T extends { readonly id: string }>(
  previous: readonly T[],
  current: readonly T[],
) {
  const before = new Map(previous.map((item) => [item.id, item]));
  const after = new Set(current.map((item) => item.id));
  const changes = {
    added: [] as string[],
    changed: [] as string[],
    retired: [] as string[],
    unchanged: [] as string[],
  };
  for (const item of current) {
    const prior = before.get(item.id);
    if (!prior) changes.added.push(item.id);
    else if (isDeepStrictEqual(item, prior)) changes.unchanged.push(item.id);
    else changes.changed.push(item.id);
  }
  changes.retired = previous
    .filter((item) => !after.has(item.id))
    .map((item) => item.id);
  return changes;
}

function criterionIdentity(criterion: SpecificationCriterion) {
  return [criterion.scopeId, criterion.requirementId].join(" ");
}

export function initialCriterionIdentities(
  baseline: TrustedDiscoveryBaseline | null,
) {
  const identities = new Map<string, string | null>();
  for (const id of baseline?.retiredCriterionIds ?? [])
    identities.set(id, null);
  for (const criterion of baseline?.content.criteria ?? []) {
    identities.set(criterion.id, criterionIdentity(criterion));
  }
  return identities;
}

export function assessDraft(
  content: DraftContent,
  baseline: TrustedDiscoveryBaseline | null,
  evidence: readonly DiscoveryEvidence[],
  decisions: readonly DiscoveryDecision[],
  reservedIdentities: ReadonlyMap<string, string | null>,
): {
  readonly identities: typeof reservedIdentities;
  readonly draft: Pick<
    DiscoveryDraft,
    "content" | "criterionChanges" | "scopeChanges" | "provisionalCriterionIds"
  >;
} | null {
  const evidenceById = new Map(evidence.map((item) => [item.id, item]));
  const decisionsById = new Map(
    decisions.map((item) => [item.question.id, item.status]),
  );
  const identities = new Map(reservedIdentities);
  const provisionalCriterionIds: string[] = [];
  const criteria: SpecificationCriterion[] = [];

  for (const { evidenceIds, decisionIds, ...criterion } of content.criteria) {
    const identity = criterionIdentity(criterion);
    if (
      (identities.has(criterion.id) &&
        identities.get(criterion.id) !== identity) ||
      evidenceIds.some((id) => !evidenceById.has(id)) ||
      decisionIds.some((id) => !decisionsById.has(id))
    )
      return null;

    identities.set(criterion.id, identity);
    criteria.push(criterion);
    if (
      decisionIds.some((id) => decisionsById.get(id)?.kind !== "answered") ||
      evidenceIds.some((id) => {
        const kind = evidenceById.get(id)?.kind;
        return (
          kind === "assumption" ||
          kind === "conflict" ||
          kind === "missing-evidence"
        );
      })
    ) {
      provisionalCriterionIds.push(criterion.id);
    }
  }

  return {
    identities,
    draft: {
      content,
      criterionChanges: changesById(baseline?.content.criteria ?? [], criteria),
      scopeChanges: changesById(baseline?.content.scope ?? [], content.scope),
      provisionalCriterionIds,
    },
  };
}

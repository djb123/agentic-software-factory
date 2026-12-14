import {
  hasFields,
  isId,
  isIdList,
  isNonnegativeInteger,
  isPositiveInteger,
  isReference,
  listOf,
  uniqueBy,
} from "../domain/boundary.js";
import { isWorkItem } from "../domain/validate-plan.js";
import { discoveryLimitCeilings } from "./contracts.js";
import type {
  DiscoveryAnswer,
  DiscoveryCommand,
  DiscoveryEvidence,
  DiscoveryIntake,
  DiscoveryLimits,
  DiscoveryOption,
  DiscoveryOrigin,
  DiscoveryPrompt,
  DiscoveryProposal,
  DiscoveryQuestion,
  DiscoveryRevision,
  DraftContent,
  DraftCriterion,
  SpecificationContent,
  SpecificationCriterion,
  TrustedDiscoveryBaseline,
} from "./contracts.js";

export function isDiscoveryLimits(value: unknown): value is DiscoveryLimits {
  const keys = Object.keys(discoveryLimitCeilings) as (keyof DiscoveryLimits)[];
  return (
    hasFields(value, keys) &&
    keys.every((key) => {
      const limit = value[key];
      return isPositiveInteger(limit) && limit <= discoveryLimitCeilings[key];
    })
  );
}

/** Meter decoded plain data before cloning, comparing or running shape checks. */
export function checkBudget(value: unknown, limits: DiscoveryLimits) {
  let remaining = limits.maxContextBytes;

  function debit(bytes: number) {
    remaining -= bytes;
    return remaining < 0 ? ("context-limit" as const) : null;
  }

  function walk(
    item: unknown,
    depth: number,
  ): "context-limit" | "invalid" | null {
    if (depth > 16) return "invalid";
    if (typeof item === "string") {
      if (
        item.length > limits.maxTextBytes ||
        Buffer.byteLength(item) > limits.maxTextBytes
      ) {
        return "context-limit";
      }
      return debit(Buffer.byteLength(JSON.stringify(item)));
    }
    if (
      item === null ||
      typeof item === "boolean" ||
      isNonnegativeInteger(item)
    ) {
      return debit(String(item).length);
    }
    if (typeof item !== "object") return "invalid";

    const array = Array.isArray(item);
    const prototype: unknown = Object.getPrototypeOf(item);
    if (
      array
        ? prototype !== Array.prototype
        : prototype !== Object.prototype && prototype !== null
    ) {
      return "invalid";
    }
    if (array && item.length > remaining) return "context-limit";
    if (debit(2)) return "context-limit";
    const keys = Reflect.ownKeys(item);
    if (array && keys.length !== item.length + 1) return "invalid";
    if (!array && keys.length > 16) return "invalid";

    let index = 0;
    for (const key of keys) {
      if (array && key === "length") continue;
      if (typeof key !== "string" || (array && key !== String(index)))
        return "invalid";
      const field = Object.getOwnPropertyDescriptor(item, key);
      if (field?.enumerable !== true || !Object.hasOwn(field, "value"))
        return "invalid";
      if (index > 0 && debit(1)) return "context-limit";
      if (!array) {
        if (
          key.length > remaining ||
          debit(Buffer.byteLength(JSON.stringify(key)) + 1)
        ) {
          return "context-limit";
        }
      }
      const problem = walk(field.value, depth + 1);
      if (problem) return problem;
      index++;
    }
    return null;
  }

  return walk(value, 0);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isSource(value: unknown) {
  return (
    hasFields(value, ["system", "id", "revision"]) &&
    isId(value.system) &&
    isId(value.id) &&
    isId(value.revision)
  );
}

function isOrigin(value: unknown): value is DiscoveryOrigin {
  return (
    (hasFields(value, ["kind", "request"]) &&
      value.kind === "idea" &&
      isReference(value.request)) ||
    (hasFields(value, ["kind", "source"]) &&
      value.kind === "issue" &&
      isSource(value.source))
  );
}

function isEvidence(value: unknown): value is DiscoveryEvidence {
  if (
    !hasFields(value, ["id", "kind", "statement", "blocking"], ["reference"]) ||
    !isId(value.id) ||
    !isText(value.statement) ||
    typeof value.blocking !== "boolean" ||
    (Object.hasOwn(value, "reference") && !isReference(value.reference))
  )
    return false;
  switch (value.kind) {
    case "source-claim":
    case "observed-fact":
      return value.blocking === false && isReference(value.reference);
    case "assumption":
    case "conflict":
    case "missing-evidence":
      return true;
    default:
      return false;
  }
}

function isOption(value: unknown): value is DiscoveryOption {
  return (
    hasFields(value, ["id", "label", "tradeoff"]) &&
    isId(value.id) &&
    isText(value.label) &&
    isText(value.tradeoff)
  );
}

const promptFields = ["prompt", "reason", "evidenceIds", "options"] as const;

function isPromptContent(
  value: Record<string, unknown>,
  limits: DiscoveryLimits,
): boolean {
  if (
    !isText(value.prompt) ||
    !isText(value.reason) ||
    !isIdList(value.evidenceIds) ||
    !Array.isArray(value.options) ||
    value.options.length > limits.maxOptionsPerQuestion ||
    !listOf(value.options, isOption) ||
    !uniqueBy(value.options, (option) => option.id)
  )
    return false;
  if (!Object.hasOwn(value, "recommendation")) return true;
  const recommendation = value.recommendation;
  return (
    hasFields(recommendation, ["optionId", "rationale"]) &&
    isText(recommendation.rationale) &&
    value.options.some((option) => option.id === recommendation.optionId)
  );
}

export function isPrompt(
  value: unknown,
  limits: DiscoveryLimits,
): value is DiscoveryPrompt {
  return (
    hasFields(value, promptFields, ["recommendation"]) &&
    isPromptContent(value, limits)
  );
}

function isQuestion(
  value: unknown,
  limits: DiscoveryLimits,
): value is DiscoveryQuestion {
  return (
    hasFields(
      value,
      [...promptFields, "id", "prerequisites", "blocking"],
      ["recommendation"],
    ) &&
    isId(value.id) &&
    typeof value.blocking === "boolean" &&
    isIdList(value.prerequisites) &&
    isPromptContent(value, limits)
  );
}

export function citesKnownEvidence(
  prompt: DiscoveryPrompt,
  evidence: readonly DiscoveryEvidence[],
) {
  return prompt.evidenceIds.every((id) =>
    evidence.some((item) => item.id === id),
  );
}

function validGraph(questions: readonly DiscoveryQuestion[]) {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const completed = new Set<string>();
  const visiting = new Set<string>();
  function visit(question: DiscoveryQuestion): boolean {
    if (completed.has(question.id)) return true;
    if (visiting.has(question.id)) return false;
    visiting.add(question.id);
    for (const id of question.prerequisites) {
      const prerequisite = byId.get(id);
      if (
        !prerequisite ||
        (question.blocking && !prerequisite.blocking) ||
        !visit(prerequisite)
      )
        return false;
    }
    visiting.delete(question.id);
    completed.add(question.id);
    return true;
  }

  return questions.every(visit);
}

export function isIntake(
  value: unknown,
  limits: DiscoveryLimits,
): value is DiscoveryIntake {
  if (
    !hasFields(value, [
      "schemaVersion",
      "sessionId",
      "targetId",
      "origin",
      "request",
      "evidence",
      "questions",
    ])
  ) {
    return false;
  }
  const { evidence, questions } = value;
  return (
    value.schemaVersion === 1 &&
    isId(value.sessionId) &&
    isId(value.targetId) &&
    isOrigin(value.origin) &&
    isText(value.request) &&
    listOf(evidence, isEvidence) &&
    uniqueBy(evidence, (item) => item.id) &&
    Array.isArray(questions) &&
    questions.length <= limits.maxQuestions &&
    listOf(questions, (item): item is DiscoveryQuestion =>
      isQuestion(item, limits),
    ) &&
    uniqueBy(questions, (question) => question.id) &&
    validGraph(questions) &&
    questions.every((question) => citesKnownEvidence(question, evidence))
  );
}

const criterionFields = [
  "id",
  "scopeId",
  "requirementId",
  "statement",
] as const;

function criterionFieldsValid(value: Record<string, unknown>) {
  return (
    isId(value.id) &&
    isId(value.scopeId) &&
    isId(value.requirementId) &&
    isText(value.statement)
  );
}

function isCriterion(value: unknown): value is SpecificationCriterion {
  return hasFields(value, criterionFields) && criterionFieldsValid(value);
}

function isDraftCriterion(value: unknown): value is DraftCriterion {
  return (
    hasFields(value, [...criterionFields, "evidenceIds", "decisionIds"]) &&
    criterionFieldsValid(value) &&
    isIdList(value.evidenceIds) &&
    isIdList(value.decisionIds)
  );
}

function isScope(
  value: unknown,
): value is SpecificationContent["scope"][number] {
  return (
    hasFields(value, ["id", "statement"]) &&
    isId(value.id) &&
    isText(value.statement)
  );
}

function isSpecification<C extends SpecificationCriterion>(
  value: unknown,
  criterion: (item: unknown) => item is C,
): value is SpecificationContent & { readonly criteria: readonly C[] } {
  if (
    !hasFields(value, [
      "title",
      "outcome",
      "scope",
      "exclusions",
      "criteria",
    ]) ||
    !isText(value.title) ||
    !isText(value.outcome) ||
    !listOf(value.scope, isScope) ||
    value.scope.length === 0 ||
    !uniqueBy(value.scope, (item) => item.id) ||
    !listOf(value.exclusions, isText) ||
    !listOf(value.criteria, criterion) ||
    !uniqueBy(value.criteria, (item) => item.id)
  )
    return false;
  const scopeIds = new Set(value.scope.map((item) => item.id));
  return value.criteria.every((item) => scopeIds.has(item.scopeId));
}

export function isDraft(value: unknown): value is DraftContent {
  return isSpecification(value, isDraftCriterion);
}

export function isBaseline(value: unknown): value is TrustedDiscoveryBaseline {
  if (
    !hasFields(value, ["snapshot", "content", "retiredCriterionIds"]) ||
    !isWorkItem(value.snapshot) ||
    !isSpecification(value.content, isCriterion) ||
    !isIdList(value.retiredCriterionIds)
  )
    return false;
  const { snapshot, content, retiredCriterionIds } = value;
  return (
    snapshot.scopeIds.length === content.scope.length &&
    content.scope.every((item) => snapshot.scopeIds.includes(item.id)) &&
    snapshot.criterionIds.length === content.criteria.length &&
    content.criteria.every(
      (item) =>
        snapshot.criterionIds.includes(item.id) &&
        !retiredCriterionIds.includes(item.id),
    )
  );
}

function isRevision(value: unknown): value is DiscoveryRevision {
  return (
    hasFields(value, ["sessionId", "targetId", "origin", "revision"]) &&
    isId(value.sessionId) &&
    isId(value.targetId) &&
    isOrigin(value.origin) &&
    isNonnegativeInteger(value.revision)
  );
}

export function proposalResponseExpected(
  value: unknown,
  limits: DiscoveryLimits,
): DiscoveryRevision | null {
  if (typeof value !== "object" || value === null) return null;
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return null;

  // Identify a response without trusting the rest of its envelope.
  const type = Object.getOwnPropertyDescriptor(value, "type");
  const expected = Object.getOwnPropertyDescriptor(value, "expected");
  if (
    type?.enumerable !== true ||
    !Object.hasOwn(type, "value") ||
    type.value !== "submit-proposal" ||
    expected?.enumerable !== true ||
    !Object.hasOwn(expected, "value") ||
    checkBudget(expected.value, limits) ||
    !isRevision(expected.value)
  )
    return null;
  return structuredClone(expected.value);
}

function isAnswer(value: unknown): value is DiscoveryAnswer {
  return (
    (hasFields(value, ["kind", "optionId"]) &&
      value.kind === "option" &&
      isId(value.optionId)) ||
    (hasFields(value, ["kind", "text"]) &&
      value.kind === "text" &&
      isText(value.text))
  );
}

function isProposal(value: unknown): value is DiscoveryProposal {
  return (
    (hasFields(value, ["kind"]) && value.kind === "draft") ||
    (hasFields(value, ["kind", "questionId"]) &&
      value.kind === "refresh" &&
      isId(value.questionId))
  );
}

type ParsedCommand =
  | Exclude<DiscoveryCommand, { type: "submit-proposal" }>
  | {
      readonly type: "submit-proposal";
      readonly expected: DiscoveryRevision;
      readonly payload: unknown;
    };

export function isCommand(value: unknown): value is ParsedCommand {
  const fields = ["type", "expected"];
  if (
    !hasFields(value, fields, [
      "questionId",
      "answer",
      "reason",
      "proposal",
      "payload",
    ]) ||
    !isRevision(value.expected)
  )
    return false;
  switch (value.type) {
    case "cancel":
      return hasFields(value, fields);
    case "discuss":
    case "revisit":
      return (
        hasFields(value, [...fields, "questionId"]) && isId(value.questionId)
      );
    case "answer":
      return (
        hasFields(value, [...fields, "questionId", "answer"]) &&
        isId(value.questionId) &&
        isAnswer(value.answer)
      );
    case "defer":
      return (
        hasFields(value, [...fields, "questionId"], ["reason"]) &&
        isId(value.questionId) &&
        (!Object.hasOwn(value, "reason") || isText(value.reason))
      );
    case "begin-proposal":
      return (
        hasFields(value, [...fields, "proposal"]) && isProposal(value.proposal)
      );
    case "submit-proposal":
      return hasFields(value, [...fields, "payload"]);
    default:
      return false;
  }
}

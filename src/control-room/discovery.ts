import { untimed, type SimulationPolicy } from "../discovery/policy.js";
import { dependentIds } from "../discovery/session.js";
import { issueContent } from "../discovery/synthetic-issue.js";
import type { InteractionResult } from "../cli/controller.js";
import type { Detail, Step } from "./protocol.js";
import { createHash, randomUUID } from "node:crypto";
import { openInteraction } from "../cli/controller.js";
import { fixtures, scenario, sessionLimits } from "../cli/fixtures.js";
import { sessionStatus } from "../discovery/status.js";
import { hasFields, isId } from "../domain/boundary.js";
import type { Command, Intent, Receipt, Sample } from "./protocol.js";

function version(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}
function text(value: unknown) {
  return (
    typeof value === "string" &&
    value.trim() !== "" &&
    Buffer.byteLength(value) <= sessionLimits.maxTextBytes
  );
}
function intent(a: unknown): a is Intent {
  if (!hasFields(a, ["type"], ["fixtureId", "questionId", "answer", "reason"]))
    return false;
  if (a.type === "start-demo")
    return (
      hasFields(a, ["type", "fixtureId"]) &&
      fixtures.some((id) => id === a.fixtureId)
    );
  if (a.type === "cancel" || a.type === "draft" || a.type === "review")
    return hasFields(a, ["type"]);
  if (!isId(a.questionId)) return false;
  const fields = ["type", "questionId"];
  switch (a.type) {
    case "discuss":
    case "revisit":
    case "refresh":
      return hasFields(a, fields);
    case "defer":
      return (
        hasFields(a, fields, ["reason"]) &&
        (!Object.hasOwn(a, "reason") || text(a.reason))
      );
    case "answer": {
      const answer = a.answer;
      return (
        hasFields(a, [...fields, "answer"]) &&
        ((hasFields(answer, ["kind", "text"]) &&
          answer.kind === "text" &&
          text(answer.text)) ||
          (hasFields(answer, ["kind", "optionId"]) &&
            answer.kind === "option" &&
            isId(answer.optionId)))
      );
    }
    default:
      return false;
  }
}

// The wire schema contains only objects and scalars. Count keys before JSON.parse
// collapses duplicates (including differently escaped spellings of the same key).
export function decodeCommand(body: string): Command | undefined {
  let keys = 0,
    depth = 0;
  for (const [token] of body.matchAll(
    /"(?:[^"\\]|\\.)*"|[{}[:]|[-.0-9eE+]+/gu,
  )) {
    if (/^[.0-9+-]/u.test(token) && !/^(?:0|[1-9][0-9]*)$/u.test(token)) return;
    if (token === "[" || (token === "{" && ++depth > 3)) return;
    if (token === "}") depth--;
    if (token === ":") keys++;
  }
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return;
  }
  if (
    !hasFields(value, [
      "requestId",
      "expectedVersion",
      "sessionId",
      "expectedRevision",
      "action",
    ])
  )
    return;
  const { requestId, expectedVersion, sessionId, expectedRevision, action } =
    value;
  if (!isId(requestId) || !version(expectedVersion) || !intent(action)) return;
  if (
    keys !==
    5 + Object.keys(action).length + (action.type === "answer" ? 2 : 0)
  )
    return;
  if (action.type === "start-demo") {
    if (sessionId !== null || expectedRevision !== null) return;
    return { requestId, expectedVersion, sessionId, expectedRevision, action };
  }
  if (!isId(sessionId) || !version(expectedRevision)) return;
  return { requestId, expectedVersion, sessionId, expectedRevision, action };
}

function steps({ decisions }: InteractionResult["view"]): Step[] {
  const answered = new Set(
    decisions
      .filter((d) => d.status.kind === "answered")
      .map((d) => d.question.id),
  );
  return decisions.map(({ question, status }) => {
    const answer = status.kind === "answered" ? status.answer : null;
    const recorded =
      answer?.kind === "option"
        ? question.options.find((o) => o.id === answer.optionId)?.label
        : answer
          ? "Custom answer recorded"
          : undefined;
    return {
      question,
      status: status.kind,
      waiting: question.prerequisites.filter((id) => !answered.has(id)),
      impact: answer ? [...dependentIds(decisions, question.id)] : [],
      ...(recorded ? { recorded } : {}),
    };
  });
}

export function discoveryOwner(policy?: SimulationPolicy) {
  const desktop = untimed(policy);
  let highWater = 0;
  let stopped = false;
  function nextNumber() {
    return stopped || highWater === Number.MAX_SAFE_INTEGER
      ? null
      : String(highWater + 1);
  }
  let sequence = 0;
  let displayed:
    { sessionId: string; revision: number; sequence: number } | undefined;
  function clearDisplay() {
    displayed = undefined;
  }
  function reviewDetail(result: InteractionResult): Detail | undefined {
    const { view, preview } = result;
    const draft = view.draft;
    const source = preview ?? (result.inspectDraft ? draft : null);
    const content = draft?.content ?? view.baseline?.content;
    if (!source || !content) return;
    if (preview && !displayed)
      displayed = {
        sessionId: view.expected.sessionId,
        revision: view.expected.revision,
        sequence: ++sequence,
      };
    return {
      kind: "review",
      displaySequence: preview ? displayed!.sequence : null,
      operation:
        preview?.operation ??
        (view.expected.origin.kind === "idea" ? "create" : "update"),
      issue: preview?.issue ?? issueContent(content),
      content,
      previous: view.baseline?.content ?? null,
      evidence: view.evidence,
      scopeChanges: source.scopeChanges,
      criterionChanges: source.criterionChanges,
      provisional: draft?.provisionalCriterionIds ?? [],
    };
  }
  let version = 0;
  let active:
    | {
        id: string;
        fixtureId: Sample["fixtureId"];
        start: number;
        controller: ReturnType<typeof openInteraction>;
      }
    | undefined;
  let previous: { sessionId: string; outcome: "cancelled" | "expired" } | null =
    null;
  const history = new Map<string, { fingerprint: string; receipt: Receipt }>();
  const activity: {
    sessionId: string;
    version: number;
    kind: Intent["type"] | "expired";
  }[] = [];
  function record(sessionId: string, kind: Intent["type"] | "expired") {
    clearDisplay();
    activity.push({ sessionId, kind, version: ++version });
    if (activity.length > 32) activity.shift();
  }
  function clock(at: number) {
    if (!active || desktop) return;
    const remainingMs = sessionLimits.maxDurationMs - (at - active.start);
    if (remainingMs > 0) return { sessionId: active.id, remainingMs };
    previous = { sessionId: active.id, outcome: "expired" };
    record(active.id, "expired");
    active = undefined;
  }
  function state(at: number) {
    clock(at);
    let current: Sample | null = null;
    if (active) {
      const view = active.controller.read(Math.floor(at - active.start));
      current = {
        sessionId: active.id,
        fixtureId: active.fixtureId,
        revision: view.expected.revision,
        ...sessionStatus(view),
        request: view.request,
        steps: steps(view),
      };
    }
    return {
      version,
      current,
      previous,
      activity: [...activity],
      receipts: Array.from(history.values(), (item) => item.receipt),
    };
  }
  function execute(
    command: Command,
    at: number,
  ): {
    status: number;
    code?: string;
    receipt?: Receipt;
    accepted?: boolean;
    detail?: Detail | undefined;
  } {
    if (!desktop) clock(at);
    const { requestId } = command;
    // Fixed schema: sort the union of keys at all levels for a stable digest.
    const fingerprint = createHash("sha256")
      .update(
        JSON.stringify(command, [
          "requestId",
          "expectedVersion",
          "sessionId",
          "expectedRevision",
          "action",
          "type",
          "fixtureId",
          "questionId",
          "reason",
          "answer",
          "kind",
          "optionId",
          "text",
        ]),
      )
      .digest("hex");
    const prior = history.get(requestId);
    if (prior)
      return prior.fingerprint === fingerprint
        ? { status: 200, receipt: prior.receipt, accepted: false }
        : { status: 409, code: "request-conflict" };
    if (desktop) {
      if (
        !/^[1-9][0-9]{0,15}$/u.test(requestId) ||
        !Number.isSafeInteger(Number(requestId))
      )
        return { status: 400, code: "invalid-number" };
      if (Number(requestId) <= highWater)
        return { status: 410, code: "too-old" };
      if (stopped || requestId !== nextNumber())
        return { status: 409, code: stopped ? "stopped" : "gap" };
      // Keep admission closed if execution throws after a partial mutation.
      stopped = true;
    }
    const result = dispatch(command, at);
    if (!desktop && !result.receipt) return result;
    const receipt: Receipt = result.receipt ?? {
      requestId,
      version,
      outcome: "blocked",
      code: result.code!,
    };
    history.set(requestId, { fingerprint, receipt });
    if (desktop) {
      highWater++;
      if (history.size > 256) history.delete(history.keys().next().value!);
      stopped = false;
    }
    return { ...result, receipt };
  }
  function dispatch(
    {
      requestId,
      expectedVersion,
      sessionId,
      expectedRevision,
      action,
    }: Command,
    at: number,
  ) {
    if (!desktop && history.size >= 256)
      return { status: 429, code: "receipt-limit" };
    if (sessionId !== null && sessionId !== active?.id)
      return { status: 410, code: "obsolete-session" };
    if (expectedVersion !== version)
      return { status: 409, code: "stale-version" };
    let blocker;
    let detail: Detail | undefined;
    if (action.type === "start-demo") {
      if (active) return { status: 409, code: "cancel-first" };
      const id = randomUUID();
      active = {
        id,
        start: at,
        fixtureId: action.fixtureId,
        controller: openInteraction(
          scenario(action.fixtureId, id),
          sessionLimits,
          policy,
        ),
      };
      record(id, action.type);
    } else {
      if (!active || expectedRevision === null)
        return { status: 410, code: "obsolete-session" };
      const elapsedMs = Math.floor(at - active.start);
      if (
        active.controller.read(elapsedMs).expected.revision !== expectedRevision
      )
        return { status: 409, code: "stale-revision" };
      const proposal =
        action.type === "draft"
          ? { kind: "draft" }
          : action.type === "refresh"
            ? { kind: "refresh", questionId: action.questionId }
            : null;
      let result = active.controller.perform({
        expectedRevision,
        elapsedMs,
        action: proposal ? { type: "begin-proposal", proposal } : action,
      });
      if (proposal && !result.blocker)
        result = active.controller.perform({
          expectedRevision: result.view.expected.revision,
          elapsedMs,
          action: { type: "respond" },
        });
      blocker = result.blocker;
      if (result.discussion)
        detail = { kind: "discussion", evidence: result.discussion.evidence };
      if (action.type === "review") detail = reviewDetail(result);
      if (!detail && blocker)
        detail = { kind: "blocked", nextAction: blocker.nextAction };
      if (result.view.expected.revision !== expectedRevision)
        record(active.id, action.type);
      if (result.view.review === "cancelled") {
        previous = { sessionId: active.id, outcome: "cancelled" };
        active = undefined;
      }
    }
    const receipt: Receipt = {
      requestId,
      version,
      outcome: blocker ? "blocked" : "accepted",
      ...(blocker ? { code: blocker.code } : {}),
    };

    return {
      status: 200,
      receipt,
      accepted: !blocker,
      detail,
    };
  }
  return { clock, state, execute, clearDisplay, nextNumber };
}

import type {
  DiscoveryView,
  SpecificationChanges,
} from "../discovery/contracts.js";
import type { SyntheticReviewPreview } from "../discovery/publication.js";
import type { InteractionResult } from "./controller.js";
import { fixtures } from "./fixtures.js";

export function welcome(name: string, version: string) {
  return `       )    )              ${name.toUpperCase()}
      ||   ||              v${version}
   ___||___||___           SIMULATION MODE
  /____________/|
 |  []  []  [] | |         Ideas in.
 |  []  []  __ | /         Quality software out.
 |_________|__||/

SIMULATION ONLY - local fixtures; no provider, GitHub write, or execution.

Commands
  factory discover                Explore a new CSV export idea
  factory refine 42               Refine an incomplete fixture issue
  factory refine 42@r1            Review an exact approved fixture (no questions)
  factory doctor [--json]         Check local simulation readiness
  factory --help | --version      Show help or version

Discover/refine: use a terminal, or pass a version 1 JSON script on stdin with --headless.
See docs/factory-cli.md for examples.
`.trimEnd();
}

export function doctor(version: string, runtime: string) {
  return {
    version,
    runtime: {
      node: runtime,
      requiredNode: "24.x",
      compatible: runtime.startsWith("24."),
      requiredNpm: "11.x (setup)",
      npm: "not checked",
    },
    available: [
      "fixture discovery",
      "fixture refinement",
      "synthetic review",
      "synthetic publication and verification",
      "headless replay",
    ],
    fixtures,
    unavailable: {
      provider: "not enabled; no provider probed",
      github: "not enabled; no service contacted",
      auth: "not checked; no credentials inspected",
      execution: "not enabled",
      ui: "not implemented",
    },
  };
}

export function doctorText(report: ReturnType<typeof doctor>) {
  const { runtime } = report;
  return [
    `Factory ${report.version} doctor | SIMULATION ONLY`,
    `Node ${runtime.node}: ${runtime.compatible ? "compatible" : "unsupported; use 24 LTS"} (requires ${runtime.requiredNode})`,
    `npm: ${runtime.npm} (requires ${runtime.requiredNpm})`,
    `Available: ${report.available.join(", ")}`,
    `Fixtures: ${report.fixtures.join(", ")}`,
    ...Object.entries(report.unavailable).map(
      ([item, status]) => `${item}: ${status}`,
    ),
  ].join("\n");
}

const controls = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;

function safeInline(value: string) {
  // Reserve a single opening angle bracket for control markers.
  return value
    .replaceAll("<", "<<")
    .replace(
      controls,
      (char) =>
        `<U+${char.codePointAt(0)?.toString(16).toUpperCase().padStart(4, "0")}>`,
    );
}

function safeBody(body: string) {
  return body.split("\n").map(safeInline).join("\n");
}

export function machineLine(payload: object) {
  return JSON.stringify({
    schemaVersion: 1,
    simulation: true,
    ...payload,
  }).replace(controls, (char) =>
    char
      .split("")
      .map((unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`)
      .join(""),
  );
}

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

export function machineResult({
  view,
  inspectDraft,
  ...details
}: InteractionResult) {
  return {
    ...details,
    view: sessionStatus(view),
    ...(inspectDraft ? { draft: view.draft } : {}),
  };
}

export const terminalCommands = [
  "answer <id> <option>   say <id> <text>   discuss <id>",
  "defer <id> [reason]    revisit <id>      refresh <id>",
  "draft   review   approve   authorize   publish   verify",
  "status  help     cancel",
].join("\n");

function questionText(question: NonNullable<DiscoveryView["nextQuestion"]>) {
  return [
    `Question [${question.id}]: ${safeInline(question.prompt)}`,
    `Why: ${safeInline(question.reason)}`,
    ...question.evidence.map(
      ({ kind, statement, reference }) =>
        `  ${kind}: ${safeInline(statement)}${reference ? ` (${reference.id}@${reference.version})` : ""}`,
    ),
    ...question.options.map(
      ({ id, label, tradeoff }) =>
        `  ${id}: ${safeInline(label)} - ${safeInline(tradeoff)}`,
    ),
    ...(question.recommendation
      ? [
          `Suggested: ${question.recommendation.optionId} - ${safeInline(question.recommendation.rationale)}`,
        ]
      : []),
    `Reply with ${question.options.length ? `answer ${question.id} <option> or ` : ""}say ${question.id} <text>.`,
  ];
}

function originText(expected: DiscoveryView["expected"]) {
  const { targetId, origin } = expected;
  return origin.kind === "idea"
    ? `${targetId} | idea ${origin.request.id}@${origin.request.version}`
    : `${targetId} | ${origin.source.system} issue ${origin.source.id}@${origin.source.revision}`;
}

export function terminalHeader(view: DiscoveryView) {
  return `SIMULATION ONLY | ${originText(view.expected)}\n${safeInline(view.request)}\nBuilt-in prompts and proposals are fixtures, not real specification work.\nType help for commands; cancel or Ctrl+C to stop.`;
}

export function terminalStatus(view: DiscoveryView) {
  const status = sessionStatus(view);
  const decisionStates = status.decisions.map(
    ({ id, status, prerequisites }) =>
      `${id}: ${status}${status === "reconsider" ? ` (refresh after ${prerequisites.join(", ")})` : ""}`,
  );
  return [
    `\nRevision ${view.expected.revision} | ${view.review}`,
    ...(decisionStates.length
      ? [`Decisions: ${decisionStates.join("; ")}`]
      : []),
    ...view.blockers.map(({ code, nextAction }) => `  ${code}: ${nextAction}`),
    ...(view.nextQuestion ? questionText(view.nextQuestion) : []),
    ...(view.review === "existing-baseline"
      ? [
          "No interview needed. Type review to see the existing approved fixture; then verify (no write).",
        ]
      : []),
    ...(view.review === "needs-draft"
      ? ["Type draft to generate a fixture proposal."]
      : []),
    ...(view.review === "content-review"
      ? ["Type review to see exact synthetic publication content."]
      : []),
  ].join("\n");
}

function diffText(label: string, changes: SpecificationChanges) {
  return `${label}: ${Object.entries(changes)
    .map(
      ([kind, ids]: [string, readonly string[]]) =>
        `${kind} [${ids.join(", ")}]`,
    )
    .join("; ")}`;
}

function exactReview(preview: SyntheticReviewPreview) {
  const previous = preview.baseline?.content;
  const changedScope = [
    ...preview.scopeChanges.changed,
    ...preview.scopeChanges.retired,
  ];
  const changedCriteria = [
    ...preview.criterionChanges.changed,
    ...preview.criterionChanges.retired,
  ];
  const previousStatements = [
    ...(previous?.scope.filter(({ id }) => changedScope.includes(id)) ?? []),
    ...(previous?.criteria.filter(({ id }) => changedCriteria.includes(id)) ??
      []),
  ];
  return [
    `EXACT SYNTHETIC REVIEW | ${preview.operation} | ${originText(preview.expected)}`,
    `Revision: ${preview.expected.revision} | unresolved blockers: none`,
    ...(preview.baseline
      ? [
          `Approved baseline: ${preview.baseline.snapshot.source.id}@${preview.baseline.snapshot.source.revision}`,
        ]
      : []),
    diffText("Scope", preview.scopeChanges),
    diffText("Criteria", preview.criterionChanges),
    ...previousStatements.map(
      ({ id, statement }) => `  Before [${id}]: ${safeInline(statement)}`,
    ),
    preview.decisions.length ? "Decisions:" : "Decisions: none",
    ...preview.decisions.map(({ question, status }) => {
      const selected =
        status.kind === "answered"
          ? status.answer.kind === "text"
            ? status.answer.text
            : status.answer.optionId
          : status.kind === "deferred"
            ? status.reason
            : undefined;
      return `  ${question.id}: ${status.kind}${selected === undefined ? "" : ` - ${safeInline(selected)}`}`;
    }),
    "Display: controls use <U+...>; a literal < is doubled. Approved bytes are unchanged.",
    `Title: ${safeInline(preview.issue.title)}`,
    "Body:",
    safeBody(preview.issue.body),
    preview.operation === "verify"
      ? "Type verify to check the exact existing fixture. No write."
      : "Type approve to approve these bytes, authorize to separately authorize the operation, then publish to simulate it. No live actions.",
  ].join("\n");
}

export function terminalResult(result: InteractionResult) {
  if (result.preview) return exactReview(result.preview);
  if (result.discussion) return questionText(result.discussion).join("\n");
  if (result.recorded === "content")
    return "Synthetic content approval recorded. No write. Type authorize for separate publication authorization.";
  if (result.recorded === "publication")
    return "Synthetic publication authorization recorded. No write. Type publish to simulate and verify.";
  if (result.snapshot)
    return `Verified synthetic snapshot (no dispatch):\n${JSON.stringify(result.snapshot, null, 2)}`;
  const draft = result.inspectDraft ? result.view.draft : null;
  if (draft)
    return [
      "INSPECTABLE FIXTURE DRAFT (not eligible for approval)",
      diffText("Scope", draft.scopeChanges),
      diffText("Criteria", draft.criterionChanges),
      `Provisional criteria: ${draft.provisionalCriterionIds.join(", ") || "none"}`,
      safeBody(JSON.stringify(draft.content, null, 2)),
    ].join("\n");
  return null;
}

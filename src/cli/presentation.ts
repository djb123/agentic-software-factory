import type {
  DiscoveryDecision,
  DiscoveryEvidence,
  DiscoveryView,
  SpecificationChanges,
} from "../discovery/contracts.js";
import type { WriteStream } from "node:tty";
import type { SyntheticReviewPreview } from "../discovery/publication.js";
import type { InteractionResult } from "./controller.js";
import { fixtures } from "./fixtures.js";

export function welcome(name: string, version: string) {
  return `
       )    )              ${name.toUpperCase()}
      ||   ||              v${version}
   ___||___||___           SIMULATION MODE
  /____________/|
 |  []  []  [] | |         Ideas in.
 |  []  []  __ | /         Quality software out.
 |_________|__||/

SIMULATION ONLY - local fixtures; no provider, GitHub write, or execution.

Commands
  factory discover                Preview the first step for your own idea
  factory refine <issue>          Start from an existing issue (live access unavailable)
  factory demo                    Try a guided example
  factory ui                      Open the paired local Control Room (build and terminal required)
  factory doctor [--json]         Check local readiness
  factory --help | --version      Show help or version

For scripted examples, see docs/factory-cli.md.
`;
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
    ui: "build and private terminal required; checked on factory ui launch",
    unavailable: {
      provider: "not enabled; no provider probed",
      github: "not enabled; no service contacted",
      auth: "not checked; no credentials inspected",
      execution: "not enabled",
    },
  };
}

export function doctorText(report: ReturnType<typeof doctor>) {
  const { runtime } = report;
  return [
    `Factory ${report.version} — Local readiness`,
    "",
    "Runtime",
    runtime.compatible
      ? `  Ready: Node ${runtime.node} (24 LTS)`
      : `  Needs attention: Node ${runtime.node}; use Node 24 LTS. Run nvm use if you use nvm.`,
    "  Not checked: npm (11.x is required for setup)",
    "",
    "Available locally",
    "  Guided discovery and refinement examples, specification review,",
    "  simulated publishing and verification, and scripted replay.",
    "  Start with factory demo.",
    "  Control Room: run factory ui after npm run build; readiness is checked at launch.",
    "",
    "Not available",
    "  Live idea analysis, issue lookup, publishing, or execution.",
    "  Providers and GitHub were not contacted; credentials were not checked.",
  ].join("\n");
}

const controls = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;

export function safeInline(value: string) {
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
  "text <answer>   Use literal text for numbers or words that look like commands",
].join("\n");

const tones = { nav: 36, success: 32, warning: 33, muted: 2 } as const;
export type DemoStyle = (tone: keyof typeof tones, text: string) => string;
const plain: DemoStyle = (_tone, text) => text;

export function demoStyle(stream: WriteStream): DemoStyle {
  if (
    !stream.isTTY ||
    process.env.NO_COLOR !== undefined ||
    process.env.TERM === "dumb" ||
    !stream.hasColors?.()
  )
    return plain;
  return (tone, text) => `\x1b[${tones[tone]}m${text}\x1b[0m`;
}

export function guidedHelp(
  view: DiscoveryView,
  preview: InteractionResult["preview"],
  style: DemoStyle,
) {
  const sections = [
    "",
    style(
      "nav",
      view.nextQuestion
        ? "Understand the question:"
        : "Understand the specification:",
    ),
    view.nextQuestion
      ? "  context    See the evidence and assumptions.\n  discuss    Show the fixture explanation and choices (no AI discussion)."
      : "  review     See the exact title, body, and changes.\n  context    See the evidence and assumptions after opening review.",
    "",
    style("nav", "Manage your decisions:"),
    "  defer      Set the current question aside.\n  revisit    Reopen an answered or deferred decision.\n  refresh    Update a question affected by an earlier answer.",
    "",
    style("nav", "Other commands:"),
    "  status     Show technical details.\n  cancel     End the demo.",
    ...(view.nextQuestion
      ? ["", "At Answer>, enter a choice number or write your own answer."]
      : []),
  ];
  if (preview || view.review === "needs-draft") {
    const next =
      preview?.operation === "verify"
        ? "  verify     Check the exact existing sample without writing."
        : preview
          ? "  approve    Accept the exact reviewed content.\n  authorize  Separately allow the simulated write.\n  publish    Simulate the write and verify the result."
          : "  draft      Prepare a sample specification, then type review.";
    sections.push("", style("nav", "Review and publication:"), next);
  }
  return [
    ...sections,
    "",
    style("nav", "help advanced") + "  Show technical command syntax.",
    "",
  ].join("\n");
}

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
  ];
}

function originText(expected: DiscoveryView["expected"]) {
  const { targetId, origin } = expected;
  return origin.kind === "idea"
    ? `${targetId} | idea ${origin.request.id}@${origin.request.version}`
    : `${targetId} | ${origin.source.system} issue ${origin.source.id}@${origin.source.revision}`;
}

const evidenceLabels = {
  "source-claim": "From the request",
  "observed-fact": "Known",
  assumption: "Assumption",
  conflict: "Conflict",
  "missing-evidence": "Missing evidence",
} as const;

function evidenceText(
  { kind, statement }: DiscoveryEvidence,
  style: DemoStyle,
) {
  const label = evidenceLabels[kind] + ":";
  const caution =
    kind === "assumption" || kind === "conflict" || kind === "missing-evidence";
  return `  ${style(caution ? "warning" : "nav", label)} ${safeInline(statement)}`;
}

export function questionContext(
  question: NonNullable<DiscoveryView["nextQuestion"]>,
  style: DemoStyle = plain,
) {
  const known = question.evidence.filter(
    ({ kind }) => kind === "observed-fact",
  );
  const assumptions = question.evidence.filter(
    ({ kind }) => kind === "assumption",
  );
  const other = question.evidence.filter(
    ({ kind }) => kind !== "observed-fact" && kind !== "assumption",
  );
  const groups = [known, assumptions, other].filter((group) => group.length);
  return [
    style("muted", `Why: ${safeInline(question.reason)}`),
    ...(groups.length
      ? groups.map((group) =>
          group.map((item) => evidenceText(item, style)).join("\n"),
        )
      : [style("muted", "  No additional evidence for this question.")]),
  ].join("\n\n");
}

export function reviewContext(
  { basis: { evidence } }: SyntheticReviewPreview,
  style: DemoStyle,
) {
  return [
    style("nav", "Evidence and assumptions for this specification"),
    ...(evidence.length
      ? evidence.map((item) => {
          const { reference } = item;
          const source = reference
            ? ` (${safeInline(`${reference.id}@${reference.version}`)})`
            : "";
          return (
            evidenceText(item, style) + (source ? style("muted", source) : "")
          );
        })
      : ["  No governing evidence was recorded for this sample."]),
    "The specification and its approval status are unchanged.",
  ].join("\n");
}

const blockerMessages: Readonly<Record<string, string>> = {
  "invalid-command":
    "That input could not be used. Check the choices or type help.",
  "stale-revision":
    "The question changed. Read the current choices before trying again.",
  "context-limit":
    "The text or session is too large. Try a shorter answer; nothing was truncated.",
  "unavailable-question":
    "That decision isn't ready. Resolve or refresh earlier decisions first.",
  "unresolved-decision":
    "Answer the required questions before approving a specification.",
  "deferred-decision":
    "A required decision was deferred. Type revisit to reopen it.",
  "needs-reconsideration":
    "Earlier choices changed. Type refresh when the preceding decisions are answered.",
  "review-unavailable":
    "There is no specification ready to review. Follow the next step in the demo.",
  "preview-mismatch":
    "Type review to see the current specification before continuing.",
  "content-approval-required":
    "Type approve to accept the reviewed content first.",
  "publication-authorization-required":
    "Type authorize to separately allow the simulated write first.",
  "wrong-operation":
    "Use the next step shown in the review. An existing baseline can only be verified.",
  "write-conflict":
    "The sample changed before publication. Nothing was written. This demo has ended.",
  "reconciliation-required":
    "The simulated write could not be confirmed. Stop for human reconciliation; do not retry.",
  "time-limit": "This demo has reached its time limit.",
};

export function blockerText({
  code,
  nextAction,
}: {
  code: string;
  nextAction: string;
}) {
  return blockerMessages[code] ?? nextAction;
}

export function guidedPrompt(view: DiscoveryView, style: DemoStyle) {
  const { nextQuestion, decisions } = view;
  const material = decisions.filter(({ question }) => question.blocking);
  const answered = material.filter(
    ({ status }) => status.kind === "answered",
  ).length;
  const deferred = material.some(({ status }) => status.kind === "deferred");
  const reopened = material.some(({ status }) => status.kind === "reconsider");
  const notes = [
    ...(deferred
      ? ["A required decision is deferred. Type revisit to return to it."]
      : []),
    ...(reopened
      ? [
          "Earlier choices changed. Related answers need a fresh look; use refresh after answering the earlier questions.",
        ]
      : []),
  ];
  if (nextQuestion) {
    const { prompt, reason, options, recommendation } = nextQuestion;
    // Use the focused question's position in the current decision list, not the
    // count answered. Dependencies can return the interview to an earlier item.
    const position =
      decisions.findIndex(({ question }) => question.id === nextQuestion.id) +
      1;
    const heading = "DISCOVERY DEMO";
    const rule = "-".repeat(52);
    const marker = `Question ${position} of ${decisions.length}`.padStart(
      rule.length - heading.length,
    );
    const choices = options.map(({ id, label, tradeoff }, index) => {
      const recommended = recommendation?.optionId === id;
      return [
        `${style("nav", `[${index + 1}]`)} ${safeInline(label)}${recommended ? style("success", " (recommended)") : ""}`,
        style("muted", `    ${safeInline(tradeoff)}`),
        ...(recommended
          ? [style("success", `    ${safeInline(recommendation.rationale)}`)]
          : []),
      ].join("\n");
    });
    return [
      "",
      style("nav", heading + marker),
      style("muted", rule),
      "",
      ...(notes.length || answered !== position - 1
        ? [
            style(
              "muted",
              `${answered} of ${material.length} required decisions answered`,
            ),
            ...notes.map((note) => style("warning", note)),
            "",
          ]
        : []),
      safeInline(prompt),
      "",
      style("muted", safeInline(reason)),
      "",
      options.length
        ? [
            ...choices,
            `${style("nav", `[${options.length + 1}]`)} Provide my own answer`,
          ].join("\n\n")
        : style("muted", "Write your answer in your own words."),
      "",
      style("muted", rule),
      style("nav", "context · discuss · defer · revisit · help · cancel"),
      "",
    ].join("\n");
  }
  switch (view.review) {
    case "existing-baseline":
      return "\nNo interview needed. Type review to see the approved sample before verifying it (no write).";
    case "needs-draft":
      return `\nAll ${material.length} required decisions answered. Type draft to prepare a sample specification.`;
    case "content-review":
      return "\nThe specification is ready. Type review to read the exact proposed content.";
    default:
      return [
        "",
        ...notes,
        ...view.blockers
          .filter(
            ({ code }) =>
              code !== "deferred-decision" && code !== "needs-reconsideration",
          )
          .map(blockerText),
      ]
        .map((text) => (text ? style("warning", text) : ""))
        .join("\n");
  }
}

export function decisionMenu(
  title: string,
  decisions: DiscoveryView["decisions"],
  style: DemoStyle,
) {
  return [
    "",
    style("nav", title),
    "",
    ...decisions.map(
      ({ question, status }, index) =>
        `  ${style("nav", `[${index + 1}]`)} ${safeInline(question.prompt)}${status.kind === "deferred" ? style("warning", " (deferred)") : ""}`,
    ),
    "Enter a number, or type back to return.",
    "",
  ].join("\n");
}

export function terminalStatus(view: DiscoveryView) {
  const status = sessionStatus(view);
  const decisionStates = status.decisions.map(
    ({ id, status, prerequisites }) =>
      `${id}: ${status}${status === "reconsider" ? ` (refresh after ${prerequisites.join(", ")})` : ""}`,
  );
  return [
    `\nRevision ${view.expected.revision} | ${view.review}`,
    safeInline(originText(view.expected)),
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

function reviewChanges(
  label: string,
  changes: SpecificationChanges,
  previous: readonly { id: string; statement: string }[],
  current: readonly { id: string; statement: string }[],
) {
  const { added, changed, retired, unchanged } = changes;
  const statement = (items: typeof previous, id: string) =>
    safeInline(items.find((item) => item.id === id)?.statement ?? "");
  return [
    `${label}: ${added.length} added, ${changed.length} changed, ${retired.length} removed, ${unchanged.length} unchanged`,
    ...added.map((id) => `  Added: ${statement(current, id)}`),
    ...changed.map(
      (id) =>
        `  Changed: ${statement(previous, id)} → ${statement(current, id)}`,
    ),
    ...retired.map((id) => `  Removed: ${statement(previous, id)}`),
  ];
}

export function answerLabel({ question, status }: DiscoveryDecision) {
  if (status.kind !== "answered") return undefined;
  const { answer } = status;
  return answer.kind === "text"
    ? answer.text
    : question.options.find(({ id }) => id === answer.optionId)?.label;
}

function exactReview(preview: SyntheticReviewPreview, style: DemoStyle) {
  const previous = preview.baseline?.content;
  const content = preview.draft?.content ?? previous;
  const operation = {
    create: "Create a sample issue",
    update: "Update the sample issue",
    verify: "Verify the approved sample (no write)",
  }[preview.operation];
  return [
    "",
    style("nav", "EXACT SYNTHETIC REVIEW"),
    `Operation: ${operation}`,
    `Target and source: ${safeInline(originText(preview.expected))}`,
    ...(preview.baseline && preview.operation === "update"
      ? [
          `Compared with approved baseline: ${preview.baseline.snapshot.source.id}@${preview.baseline.snapshot.source.revision}`,
        ]
      : []),
    "Blockers: none",
    ...reviewChanges(
      "Scope",
      preview.scopeChanges,
      previous?.scope ?? [],
      content?.scope ?? [],
    ),
    ...reviewChanges(
      "Acceptance criteria",
      preview.criterionChanges,
      previous?.criteria ?? [],
      content?.criteria ?? [],
    ),
    ...(preview.decisions.length ? ["Decisions:"] : []),
    ...preview.decisions.map(
      (decision) =>
        `  ${safeInline(decision.question.prompt)} — ${safeInline(answerLabel(decision) ?? "Not answered")}`,
    ),
    "",
    "Exact issue content (controls appear as <U+...>; a literal < is doubled):",
    `Title: ${safeInline(preview.issue.title)}`,
    "Body:",
    safeBody(preview.issue.body),
    "",
    preview.operation === "verify"
      ? "Next: type verify to check the existing approved sample. No write."
      : "Next: type approve if this is the content you want. Approval alone does not write anything.",
    "Type context to see the evidence and assumptions behind this review.",
  ].join("\n");
}

export function terminalResult(
  result: InteractionResult,
  style: DemoStyle = plain,
) {
  if (result.preview) return exactReview(result.preview, style);
  if (result.discussion)
    return [
      "",
      `${style("nav", "Discuss:")} ${safeInline(result.discussion.prompt)}`,
      "",
      "Interactive AI discussion is not enabled in simulation mode.",
      "",
      questionContext(result.discussion, style),
      "",
      style("muted", "No decision was recorded."),
    ].join("\n");
  if (result.recorded === "content")
    return (
      style("success", "Content approved. Nothing was written.") +
      "\nNext: type authorize to separately allow the simulated write."
    );
  if (result.recorded === "publication")
    return (
      style("success", "Simulated write authorized. Nothing was written.") +
      "\nNext: type publish to simulate publication and check what was written."
    );
  const draft = result.inspectDraft ? result.view.draft : null;
  if (draft)
    return [
      "SAMPLE DRAFT (not eligible for approval)",
      diffText("Scope", draft.scopeChanges),
      diffText("Criteria", draft.criterionChanges),
      `Provisional criteria: ${draft.provisionalCriterionIds.join(", ") || "none"}`,
      safeBody(JSON.stringify(draft.content, null, 2)),
    ].join("\n");
  return null;
}

import type { InteractionEvent } from "../../src/cli/controller.js";

export function event(
  expectedRevision: number,
  type: string,
  fields: Record<string, unknown> = {},
  elapsedMs = 0,
): InteractionEvent {
  return { expectedRevision, elapsedMs, action: { type, ...fields } };
}

export function candidate(filename = "summary.csv") {
  return [
    event(0, "answer", {
      questionId: "a-access",
      answer: { kind: "option", optionId: "members" },
    }),
    event(1, "answer", {
      questionId: "b-fields",
      answer: { kind: "option", optionId: "summary" },
    }),
    event(2, "answer", {
      questionId: "c-empty",
      answer: { kind: "text", text: "Header row only" },
    }),
    event(3, "answer", {
      questionId: "d-name",
      answer: { kind: "text", text: filename },
    }),
    event(4, "begin-proposal", { proposal: { kind: "draft" } }),
    event(5, "respond"),
  ];
}

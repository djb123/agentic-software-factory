import type { Sample } from "../../src/control-room/protocol.js";
export interface Editor {
  sessionId: string;
  fixtureId: string;
  revision: number;
  step: string;
  choice: string;
  text: string;
}
export function openEditor(
  sample: Sample,
  step = sample.nextQuestion?.id ?? "",
): Editor {
  return {
    sessionId: sample.sessionId,
    fixtureId: sample.fixtureId,
    revision: sample.revision,
    step,
    choice: "",
    text: "",
  };
}
export function matches(editor: Editor, sample: Sample | null) {
  return (
    sample &&
    editor.sessionId === sample.sessionId &&
    editor.fixtureId === sample.fixtureId &&
    editor.revision === sample.revision &&
    (!editor.step ||
      sample.steps.some(
        (s) =>
          s.question.id === editor.step &&
          !s.waiting.length &&
          s.status !== "reconsider",
      ))
  );
}

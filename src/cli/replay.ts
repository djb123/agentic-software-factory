import type { InteractionEvent, InteractionResult } from "./controller.js";

export function sessionExitCode(result: InteractionResult) {
  if (result.view.review === "cancelled") return 130;
  if (
    result.blocker?.code === "reconciliation-required" ||
    result.blocker?.code === "write-conflict"
  ) {
    return 1;
  }
  if (result.snapshot) return 0;
  return undefined;
}

export function replayEvents(
  events: readonly InteractionEvent[],
  perform: (event: InteractionEvent) => InteractionResult,
  report: (result: InteractionResult, index: number) => void,
) {
  let exitCode = 0;
  for (const [index, event] of events.entries()) {
    const result = perform(event);
    report(result, index);
    const terminal = sessionExitCode(result);
    // A verified snapshot ends the replay, but does not erase earlier rejections.
    if (terminal !== undefined) return terminal === 0 ? exitCode : terminal;
    if (result.blocker) exitCode = 1;
  }
  return exitCode;
}

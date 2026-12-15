import { randomUUID } from "node:crypto";
import type { DiscoveryView } from "../discovery/contracts.js";
import { openInteraction } from "./controller.js";
import type { InteractionResult } from "./controller.js";
import { fixtures, scenario, sessionLimits } from "./fixtures.js";
import type { FixtureId } from "./fixtures.js";
import { parseLine, readLines } from "./input.js";
import {
  answerLabel,
  blockerText,
  decisionMenu,
  demoStyle,
  guidedHelp,
  guidedPrompt,
  questionContext,
  reviewContext,
  safeInline,
  terminalCommands,
  terminalResult,
  terminalStatus,
} from "./presentation.js";
import type { DemoStyle } from "./presentation.js";
import { sessionExitCode } from "./replay.js";

function out(text: string) {
  process.stdout.write(text + "\n");
}

function prompt(label: string, style?: DemoStyle) {
  const marker = label + ">";
  process.stdout.write((style ? style("nav", marker) : marker) + " ");
}

export async function intakePreview(cancelled: AbortSignal) {
  const deadline = AbortSignal.timeout(sessionLimits.maxDurationMs + 1);
  out(
    "What would you like to build?\n" +
      "Live discovery is not enabled. This is an intake preview: your idea stays local and is not analyzed or saved.\n" +
      "Enter a short idea, or type cancel.",
  );
  prompt("Idea");
  try {
    for await (const line of readLines(
      process.stdin,
      AbortSignal.any([deadline, cancelled]),
    )) {
      const idea = line.trim();
      if (cancelled.aborted || idea === "cancel") break;
      if (idea) {
        out(
          "Real discovery is not enabled yet. No questions or specification were generated. Nothing was saved or sent.\nTry factory demo to see how discovery works with a sample.",
        );
        return 3;
      }
      out(
        "Enter an idea to try the preview, or type cancel. No sample will be substituted.",
      );
      prompt("Idea");
    }
  } catch (cause) {
    if (deadline.aborted && !cancelled.aborted) {
      out("\nThe intake preview timed out.");
      return 1;
    }
    if (!cancelled.aborted) throw cause;
  }
  out("\nIntake cancelled. Nothing was saved or sent.");
  return 130;
}

const sampleNames = {
  idea: "New idea example",
  "42": "Incomplete issue",
  "42@r1": "Approved baseline",
} as const;

function demoMenu(style: DemoStyle) {
  return [
    style("nav", "DISCOVERY DEMO — Choose a local example"),
    "",
    ...fixtures.map(
      (id, index) => `  ${style("nav", `${index + 1}.`)} ${sampleNames[id]}`,
    ),
    `  ${style("nav", "4.")} Exit`,
    "",
  ].join("\n");
}

function numberChoice(text: string) {
  return /^[0-9]+$/u.test(text) ? Number(text) - 1 : null;
}

type Action = NonNullable<ReturnType<typeof parseLine>>;

function questionAction(line: string, view: DiscoveryView): Action | null {
  const question = view.nextQuestion;
  const number = numberChoice(line);
  if (!question || !line) return null;
  const questionId = question.id;
  if (number !== null) {
    const option = question.options[number];
    return option
      ? {
          type: "answer",
          questionId,
          answer: { kind: "option", optionId: option.id },
        }
      : null;
  }
  if (line === "discuss") return { type: line, questionId };
  if (line === "defer") return { type: line, questionId };
  // Preserve the advanced command namespace. Use "text …" for literal answers
  // that look like commands or choice numbers.
  if (
    /^(answer|say|defer|discuss|revisit|refresh|review|draft|respond|approve|authorize|publish|verify|status|cancel|back|help|context|text)(\s|$)/u.test(
      line,
    )
  ) {
    const text = line.match(/^text\s+(.+)$/u)?.[1];
    return text
      ? { type: "answer", questionId, answer: { kind: "text", text } }
      : null;
  }
  return { type: "answer", questionId, answer: { kind: "text", text: line } };
}

type LineIterator = ReturnType<typeof readLines>;

async function interview(
  fixture: FixtureId,
  lines: LineIterator,
  cancelled: AbortSignal,
  deadline: AbortSignal,
  start: number,
  style: DemoStyle,
) {
  const elapsedMs = () => Math.floor(performance.now() - start);
  const controller = openInteraction(scenario(fixture, randomUUID()));
  let view = controller.read(0);
  // This is only the display copy. Approval and authorization stay in the controller.
  let reviewed: InteractionResult["preview"];
  const warningStyle = demoStyle(process.stderr);

  function perform(action: Action, expectedRevision = view.expected.revision) {
    const result = controller.perform({
      action,
      expectedRevision,
      elapsedMs: elapsedMs(),
    });
    if (
      action.type === "review" ||
      result.view.expected.revision !== view.expected.revision
    )
      reviewed = result.preview;
    view = result.view;
    return result;
  }

  // A numbered response is interpreted only against the last rendered view.
  let menu:
    { kind: "revisit" | "refresh"; choices: typeof view.decisions } | undefined;
  let customAnswer: { questionId: string; revision: number } | undefined;
  out(
    `\n${style("nav", `Demo — ${sampleNames[fixture]}`)}\n\n${safeInline(view.request)}\n${style("muted", "This sample stays local. Nothing here changes a real issue.")}`,
  );
  out(guidedPrompt(view, style));

  try {
    while (!cancelled.aborted && !deadline.aborted) {
      prompt(menu ? "Decision" : view.nextQuestion ? "Answer" : "Demo", style);
      const input = await lines.next();
      if (input.done || cancelled.aborted || deadline.aborted) break;
      const line = input.value.trim();
      const shown = view;
      let expectedRevision = shown.expected.revision;
      let action = parseLine(line);

      if (customAnswer && line !== "cancel") {
        if (line === "help" || line === "help advanced") {
          out(
            [
              "",
              style("nav", "Custom answer help"),
              "",
              "Type your answer and press Enter to record it as text.",
              "To answer with a reserved word, prefix it with text. For example: text cancel",
              "",
              "  back      Return to the choices without recording an answer.",
              "  cancel    End the demo without recording an answer.",
              "",
            ].join("\n"),
          );
          continue;
        }
        if (line === "back") {
          customAnswer = undefined;
          out(guidedPrompt(shown, style));
          continue;
        }
        if (!line) {
          out(
            style(
              "warning",
              "No answer recorded. Write your answer, or type back or cancel.",
            ),
          );
          continue;
        }
        const { questionId, revision } = customAnswer;
        expectedRevision = revision;
        action = {
          type: "answer",
          questionId,
          answer: {
            kind: "text",
            text: line.match(/^text\s+(.+)$/su)?.[1] ?? line,
          },
        };
      } else if (menu && line !== "cancel") {
        if (line === "back") {
          menu = undefined;
          out(guidedPrompt(shown, style));
          continue;
        }
        const number = numberChoice(line);
        const selected = number === null ? undefined : menu.choices[number];
        if (!selected) {
          out(
            style(
              "warning",
              "Choose a displayed decision number, or type back or cancel.",
            ),
          );
          continue;
        }
        const questionId = selected.question.id;
        action =
          menu.kind === "revisit"
            ? { type: "revisit", questionId }
            : {
                type: "begin-proposal",
                proposal: { kind: "refresh", questionId },
              };
        menu = undefined;
      } else if (line === "revisit" || line === "refresh") {
        const choices = shown.decisions.filter(({ status }) =>
          line === "refresh"
            ? status.kind === "reconsider"
            : status.kind === "deferred" || status.kind === "answered",
        );
        if (!choices.length) {
          out(
            line === "revisit"
              ? "No answered or deferred decisions to revisit yet."
              : "No decisions need refreshing.",
          );
          continue;
        }
        menu = { kind: line, choices };
        out(
          decisionMenu(
            line === "revisit"
              ? "Which decision would you like to revisit?"
              : "Which question should be refreshed? Start with earlier decisions.",
            choices,
            style,
          ),
        );
        continue;
      } else if (line === "context") {
        if (shown.nextQuestion) out(questionContext(shown.nextQuestion, style));
        else if (reviewed) out(reviewContext(reviewed, style));
        else
          out(
            "No question or review is open. Type review when the specification is ready.",
          );
        continue;
      } else if (line === "help") {
        out(guidedHelp(shown, reviewed, style));
        continue;
      } else if (line === "help advanced") {
        out(`\n${style("nav", "Advanced commands")}\n\n${terminalCommands}\n`);
        continue;
      } else if (
        shown.nextQuestion?.options.length &&
        numberChoice(line) === shown.nextQuestion.options.length
      ) {
        customAnswer = {
          questionId: shown.nextQuestion.id,
          revision: expectedRevision,
        };
        out(
          `\nWrite your own answer.\n${style("nav", "back · return to choices     cancel · end the demo")}\n`,
        );
        continue;
      }

      action ??= questionAction(line, shown);
      if (!action) {
        out(
          style(
            "warning",
            !line
              ? "Nothing selected. Enter a choice or command; there is no default."
              : numberChoice(line) !== null
                ? "That number isn't a choice here. Use a displayed option or type help."
                : "That input isn't a command here. Type help for the available actions.",
          ),
        );
        continue;
      }

      let result = perform(action, expectedRevision);
      if (action.type === "begin-proposal" && !result.blocker)
        result = perform({ type: "respond" });
      if (result.blocker) {
        process.stderr.write(
          warningStyle("warning", blockerText(result.blocker)) + "\n",
        );
      } else {
        acknowledge(action, result, style);
      }
      if (!result.blocker || view.expected.revision !== shown.expected.revision)
        customAnswer = undefined;
      const detail = terminalResult(result, style);
      if (detail) out(detail);
      const exitCode = sessionExitCode(result);
      if (exitCode !== undefined) return exitCode;
      if (result.blocker?.code === "time-limit") return 1;
      if (action.type === "status") out(terminalStatus(view));
      else if (
        view.expected.revision !== shown.expected.revision ||
        result.inspectDraft ||
        result.discussion
      )
        out(guidedPrompt(view, style));
    }
  } catch (cause) {
    if (!cancelled.aborted && !deadline.aborted) throw cause;
  }

  if (cancelled.aborted || !deadline.aborted) {
    perform({ type: "cancel" });
    out("\nCancelled simulation (input closed or interrupted).");
    return 130;
  }
  out("\nThe demo reached its time limit.");
  return 1;
}

function acknowledge(
  action: Action,
  result: InteractionResult,
  style: DemoStyle,
) {
  if (result.snapshot) {
    out(
      style(
        "success",
        action.type === "verify"
          ? "Approved sample verified. Nothing was written."
          : "Simulated publication completed and verified. No real issue was changed.",
      ),
    );
    return;
  }
  switch (action.type) {
    case "answer": {
      const decision = result.view.decisions.find(
        ({ question }) => question.id === action.questionId,
      );
      const selected = decision && answerLabel(decision);
      if (selected !== undefined)
        out(style("success", `Selected: ${safeInline(selected)}`));
      break;
    }
    case "defer":
      out(style("warning", "Decision set aside. It isn't answered."));
      break;
    case "revisit":
      out("Decision reopened. Choose a new answer when it comes up.");
      break;
    case "begin-proposal":
      if (action.proposal.kind === "refresh")
        out("Question refreshed. No previous answer was restored.");
      break;
    case "cancel":
      out("Cancelled simulation.");
      break;
  }
}

export async function runDemo(
  fixture: FixtureId | undefined,
  cancelled: AbortSignal,
) {
  const style = demoStyle(process.stdout);
  // The menu and interview share one reader so lines and input limits are never reset.
  const timeout = new AbortController();
  const timer = setTimeout(
    () => timeout.abort(),
    sessionLimits.maxDurationMs + 1,
  ).unref();
  const signal = AbortSignal.any([timeout.signal, cancelled]);
  const lines = readLines(process.stdin, signal);
  try {
    if (!fixture) {
      out(demoMenu(style));
      while (!signal.aborted) {
        prompt("Choose", style);
        const input = await lines.next();
        if (input.done || signal.aborted) break;
        const choice = input.value.trim();
        if (choice === "cancel") break;
        const index = numberChoice(choice);
        if (index === fixtures.length) return 0;
        fixture = fixtures[index ?? -1];
        if (fixture) break;
        out(
          style(
            "warning",
            "Choose 1, 2, 3, or 4. Nothing is selected by default.",
          ),
        );
      }
    }
    if (fixture && !signal.aborted) {
      const start = performance.now();
      timer.refresh();
      return await interview(
        fixture,
        lines,
        cancelled,
        timeout.signal,
        start,
        style,
      );
    }
  } catch (cause) {
    if (!signal.aborted) throw cause;
  } finally {
    clearTimeout(timer);
    await lines.return(undefined);
  }
  if (!cancelled.aborted && timeout.signal.aborted) {
    out("\nThe demo menu timed out.");
    return 1;
  }
  out("\nCancelled simulation (input closed or interrupted).");
  return 130;
}

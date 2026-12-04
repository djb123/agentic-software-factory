import { getEventListeners } from "node:events";
import { expect, test } from "vitest";
import { runProcess } from "../src/codex/process.js";

test.each(["cancel-first", "protocol-first"])(
  "keeps the first observed stop reason during overlapping termination: %s",
  async (order) => {
    const controller = new AbortController();
    const result = await runProcess({
      executable: process.execPath,
      args: [
        "-e",
        'process.stdout.write("ready"); setInterval(() => {}, 1000);',
      ],
      cwd: process.cwd(),
      input: "",
      env: {},
      timeoutMs: 1000,
      signal: controller.signal,
      onStdout: () => {
        if (order === "cancel-first") controller.abort();
        else queueMicrotask(() => controller.abort());
        throw new Error(
          "Synthetic protocol failure concurrent with cancellation.",
        );
      },
    });
    expect(result.stopReason).toBe(
      order === "cancel-first" ? "cancelled" : "invalid_events",
    );
    expect(getEventListeners(controller.signal, "abort")).toHaveLength(0);
  },
);

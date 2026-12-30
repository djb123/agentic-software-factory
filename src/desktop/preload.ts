import { contextBridge, ipcRenderer } from "electron";
import {
  actionType,
  type DesktopBridge,
  type Input,
  type Operation,
} from "./bridge.js";
import { hasFields } from "../domain/boundary.js";

if (process.isMainFrame) {
  let generation: string | undefined;
  let transition = 0;
  let pending = false;
  let reading: ReturnType<typeof invoke> | undefined;
  ipcRenderer.on(
    "factory:access",
    (_event, token: string, epoch: number, available: boolean) => {
      if (generation && generation !== token) return;
      generation = token;
      transition = epoch;
      reading = undefined;
      window.dispatchEvent(
        new Event(available ? "factory-ready" : "factory-hide"),
      );
    },
  );
  async function invoke(op: Operation | "state", body: string) {
    const epoch = transition;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        ipcRenderer.invoke("factory:" + op, generation, epoch, body),
        new Promise<null>((resolve) => {
          timeout = setTimeout(() => resolve(null), 5000);
        }),
      ]);
      return epoch === transition ? result : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }
  function method(op: Operation) {
    return async (input: Input, ...extra: unknown[]) => {
      if (
        pending ||
        extra.length ||
        !hasFields(input, [
          "number",
          "expectedVersion",
          "sessionId",
          "expectedRevision",
          "args",
        ])
      )
        return null;
      pending = true;
      try {
        const { number, expectedVersion, sessionId, expectedRevision, args } =
          input;
        if (
          typeof number !== "string" ||
          !Number.isSafeInteger(expectedVersion) ||
          (sessionId !== null && typeof sessionId !== "string") ||
          (expectedRevision !== null && !Number.isSafeInteger(expectedRevision))
        )
          return null;
        if (
          !hasFields(args, [], ["questionId", "fixtureId", "answer", "reason"])
        )
          return null;
        const body = JSON.stringify(
          {
            requestId: number,
            expectedVersion,
            sessionId,
            expectedRevision,
            action: { ...args, type: actionType(op) },
          },
          (_key, value: unknown) => {
            if (
              value === undefined ||
              typeof value === "function" ||
              typeof value === "symbol" ||
              (typeof value === "number" && !Number.isSafeInteger(value))
            )
              throw Error();
            return value;
          },
        );
        if (
          body.length > 32768 ||
          new TextEncoder().encode(body).length > 32768
        )
          return null;
        return await invoke(op, body);
      } catch {
        return null;
      } finally {
        pending = false;
      }
    };
  }
  const bridge: DesktopBridge = {
    state: (...args: unknown[]) => {
      if (args.length) return Promise.resolve(null);
      if (reading) return reading;
      const request = invoke("state", "").finally(() => {
        if (reading === request) reading = undefined;
      });
      reading = request;
      return request;
    },
    start: method("start"),
    discuss: method("discuss"),
    answer: method("answer"),
    defer: method("defer"),
    revisit: method("revisit"),
    refresh: method("refresh"),
    draft: method("draft"),
    review: method("review"),
    cancel: method("cancel"),
  };
  contextBridge.exposeInMainWorld("factory", bridge);
}

import { EventEmitter, once } from "node:events";
import { spawn } from "node:child_process";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openBrowser } from "../src/control-room/open-browser.js";

vi.mock("node:child_process", () => ({ spawn: vi.fn() }));

const platform = Object.getOwnPropertyDescriptor(process, "platform");
const url = "http://127.0.0.1:43210";

function macHelper() {
  Object.defineProperty(process, "platform", { value: "darwin" });
  const child = Object.assign(new EventEmitter(), {
    exitCode: null,
    signalCode: null,
    kill: vi.fn(),
    unref: vi.fn(),
  });
  vi.mocked(spawn).mockReturnValue(
    child as unknown as ReturnType<typeof spawn>,
  );
  return child;
}

afterEach(() => {
  if (platform) Object.defineProperty(process, "platform", platform);
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("Control Room desktop handoff", () => {
  it("passes only the plain URL to the fixed macOS opener and tolerates failure", async () => {
    const child = macHelper();
    const done = openBrowser(url, new AbortController().signal);
    expect(spawn).toHaveBeenCalledExactlyOnceWith("/usr/bin/open", [url], {
      cwd: "/",
      env: { PATH: "/usr/bin:/bin", LANG: "C" },
      shell: false,
      stdio: "ignore",
    });
    child.emit("error", new Error("Opener unavailable"));
    await expect(done).resolves.toBeUndefined();
    expect(child.kill).not.toHaveBeenCalled();
  });

  it("bounds a stalled handoff and only kills its own helper", async () => {
    vi.useFakeTimers();
    const child = macHelper();
    const done = openBrowser(url, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(2999);
    expect(child.kill).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(child.kill).toHaveBeenCalledExactlyOnceWith("SIGKILL");
    await expect(done).resolves.toBeUndefined();
  });

  it.skipIf(process.platform === "win32")(
    "observes actual exit of an isolated stalled helper after timeout",
    async () => {
      Object.defineProperty(process, "platform", { value: "darwin" });
      const actual =
        await vi.importActual<typeof import("node:child_process")>(
          "node:child_process",
        );
      const helper = actual.spawn(
        process.execPath,
        ["-e", "setInterval(() => {}, 1000)"],
        {
          stdio: "ignore",
        },
      );
      const closed = once(helper, "close");
      vi.mocked(spawn).mockReturnValue(helper);
      try {
        await openBrowser(url, new AbortController().signal);
        expect(await closed).toEqual([null, "SIGKILL"]);
      } finally {
        if (helper.exitCode === null && helper.signalCode === null)
          helper.kill("SIGKILL");
        await closed;
      }
    },
    7000,
  );
});

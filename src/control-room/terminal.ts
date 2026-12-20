import { spawnSync } from "node:child_process";
import { closeSync, constants, openSync, writeSync } from "node:fs";
import { ReadStream } from "node:tty";

const clearLine = "\r\x1b[2K";

function ownsForeground() {
  // Node has no tcgetpgrp binding. Ask the system utility only for this
  // process's group and its controlling terminal's foreground group.
  const result = spawnSync(
    "/bin/ps",
    ["-o", "pgid=", "-o", "tpgid=", "-p", String(process.pid)],
    {
      cwd: "/",
      env: { LANG: "C" },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 1000,
      killSignal: "SIGKILL",
      maxBuffer: 1024,
    },
  );
  const groups = /^(\d+)\s+(\d+)$/u.exec(result.stdout?.trim() ?? "");
  return (
    result.status === 0 &&
    groups &&
    Number(groups[1]) > 0 &&
    groups[1] === groups[2]
  );
}

export function privateTerminal(
  command: (line: string) => void,
  interrupt: () => void,
  hangup: () => void,
) {
  if (
    !process.stdin.isTTY ||
    !process.stdout.isTTY ||
    process.platform === "win32" ||
    !ownsForeground()
  )
    throw new Error();
  const fd = openSync("/dev/tty", constants.O_RDWR | constants.O_NOCTTY);
  let input: ReadStream | undefined;
  let line = "";
  let showingCode = false;
  function dispose() {
    try {
      input?.destroy();
    } finally {
      closeSync(fd);
    }
  }
  try {
    input = new ReadStream(fd);
    if (!input.isTTY) throw new Error();
    input.setRawMode(true);
    input.on("data", (chunk: Buffer) => {
      for (const character of chunk.toString("utf8")) {
        if (character === "\x03") return interrupt();
        if (character === "\x04") return hangup();
        if (character === "\r" || character === "\n") {
          const submitted = line;
          line = "";
          if (submitted) command(submitted);
        } else if (character === "\x7f" || character === "\b") {
          line = line.slice(0, -1);
        } else if (line.length < 32) {
          line += character;
        }
      }
    });
    input.once("end", hangup);
    input.once("error", hangup);
  } catch (cause) {
    dispose();
    throw cause;
  }

  function write(text: string) {
    writeSync(fd, text);
  }

  function clearCode() {
    if (!showingCode) return;
    showingCode = false;
    write(clearLine);
  }

  return {
    instructions(origin: string) {
      write(
        `Factory Control Room\n${origin}\n` +
          "If nothing opens or the profile is wrong, open that address manually.\n" +
          "Verify the exact address and browser profile before entering the code.\n" +
          "Keep this terminal open to run the launcher. Ctrl+C stops it.\n" +
          "Replacement immediately disconnects the paired tab and loses unsent edits,\n" +
          "even if replacement fails. Type pair then Enter for a fresh code.\n",
      );
    },
    showCode(code: string) {
      clearCode();
      showingCode = true;
      write(
        `One-time code: up to 2 minutes from issue or 5 incorrect attempts across all tabs, while running.\n${code}`,
      );
    },
    clearCode,
    close() {
      try {
        clearCode();
      } finally {
        try {
          input?.setRawMode(false);
        } finally {
          dispose();
        }
      }
    },
  };
}

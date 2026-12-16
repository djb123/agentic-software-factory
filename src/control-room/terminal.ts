import { closeSync, constants, openSync, writeSync } from "node:fs";
import { ReadStream } from "node:tty";

const clearLine = "\r\x1b[2K";

export function privateTerminal(
  command: (line: string) => void,
  interrupt: () => void,
  hangup: () => void,
) {
  if (
    !process.stdin.isTTY ||
    !process.stdout.isTTY ||
    process.platform === "win32"
  )
    throw new Error();
  const fd = openSync("/dev/tty", constants.O_RDWR | constants.O_NOCTTY);
  let input: ReadStream | undefined;
  let line = "";
  let showingCode = false;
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
    input?.destroy();
    closeSync(fd);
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
        `Factory Control Room: ${origin}\n` +
          "If your browser does not open, open that address manually.\n" +
          "Type pair then Enter for a fresh code. Ctrl+C stops the Control Room.\n",
      );
    },
    showCode(code: string) {
      clearCode();
      showingCode = true;
      write(`Pairing code: ${code}`);
    },
    clearCode,
    close() {
      try {
        clearCode();
      } finally {
        input?.setRawMode(false);
        input?.destroy();
        closeSync(fd);
      }
    },
  };
}

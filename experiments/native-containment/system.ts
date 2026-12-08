import { constants } from "node:fs";
import { access, realpath, stat } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { command } from "./command.ts";
import { fixtureEnvironment } from "./probe.ts";
import type { Dependencies, Tool } from "./preflight.ts";

/** Explicit approved candidates only. No home/PATH crawling or account inspection. */
export function systemDependencies(
  executables: Record<Tool, string>,
  syntheticRoot: string,
): Dependencies {
  return {
    async discover(tool) {
      const candidate = executables[tool];
      if (!isAbsolute(candidate)) return undefined;
      await access(candidate, constants.X_OK);
      return candidate;
    },
    async probe(executable, args) {
      // Auth is deliberately unavailable in the real adapter for this assignment.
      if (args[0] === "login")
        return { complete: false, exitCode: null, output: "" };
      return command(
        executable,
        args,
        syntheticRoot,
        fixtureEnvironment(syntheticRoot),
      );
    },
    async directory(path) {
      const canonical = await realpath(path);
      if (!(await stat(canonical)).isDirectory()) throw new Error();
      return canonical;
    },
    async boundary() {
      // Synthetic passes cannot attest a deployment security boundary.
      return "unavailable";
    },
  };
}

import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { preflight } from "./preflight.ts";
import { systemDependencies } from "./system.ts";

// Experiment entry point, not a factory CLI. Never performs an authentication check.
const repository = fileURLToPath(new URL("../../", import.meta.url));
let root: string | undefined;
try {
  const [npm, git, codex] = process.argv.slice(2);
  if (!npm || !git || !codex) throw new Error();
  const cache = join(repository, ".cache");
  await mkdir(cache, { recursive: true });
  if ((await realpath(cache)) !== cache) throw new Error();
  root = await mkdtemp(join(cache, "native-preflight-"));
  for (const directory of ["home", "codex", "scratch"])
    await mkdir(join(root, directory));
  const result = await preflight(
    {
      nodeVersion: process.version,
      platform: process.platform,
      target: repository,
      authorizedTarget: repository,
    },
    systemDependencies({ npm, git, codex }, root),
  );
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.requirementsMet ? 0 : 1;
} catch {
  console.error(
    "Preflight unavailable. Supply approved absolute npm, Git and Codex executable paths; no automatic discovery outside those paths.",
  );
  process.exitCode = 1;
} finally {
  if (root) {
    try {
      await rm(root, { recursive: true, force: true });
    } catch {
      console.error(
        "Synthetic preflight cleanup uncertain. Stop before another run.",
      );
      process.exitCode = 1;
    }
  }
}

/** Source accounting v1. Test-only tool; reads tracked paths in this checkout. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const base = "experiments/effect-bakeoff/";
const paths = execFileSync(
  "git",
  ["ls-files", "--", `${base}effect`, `${base}shared`, `${base}tests`],
  { encoding: "utf8" },
)
  .trim()
  .split("\n");
const files = paths
  .filter((path) => /\.(ts|js|md)$/.test(path))
  .map((path) => {
    const group = path.startsWith(`${base}shared/`)
      ? "shared implementation"
      : path.startsWith(`${base}tests/`)
        ? "shared tests"
        : path.endsWith(".md")
          ? "candidate documentation"
          : path.endsWith("workflow.ts")
            ? "candidate implementation"
            : "candidate tests and measurement tools";
    return {
      path,
      group,
      nonblank: readFileSync(path, "utf8")
        .split(/\r?\n/)
        .filter((line) => line.trim().length > 0).length,
    };
  });
const totals: Record<string, number> = {};
for (const file of files)
  totals[file.group] = (totals[file.group] ?? 0) + file.nonblank;
console.log(
  JSON.stringify(
    {
      method:
        "nonblank physical lines v1; imports, comments and braces included",
      files,
      totals,
    },
    null,
    2,
  ),
);

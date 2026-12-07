// Source-accounting script v1. Nonblank physical lines, including comments.
import { log } from "node:console";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const prefix = "experiments/effect-bakeoff/";
const paths = execFileSync(
  "git",
  [
    "ls-files",
    "--",
    `${prefix}conventional`,
    `${prefix}shared`,
    `${prefix}tests`,
  ],
  { encoding: "utf8" },
)
  .trim()
  .split("\n")
  .filter(Boolean);
const totals = {};
const files = paths.map((path) => {
  let category;
  if (path.startsWith(`${prefix}shared/`)) category = "sharedSource";
  else if (path.startsWith(`${prefix}tests/`)) category = "sharedTests";
  else if (path.endsWith(".md")) category = "candidateDocumentation";
  else if (path.endsWith("/workflow.ts")) category = "candidateImplementation";
  else category = "candidateTestsAndMeasurementTools";
  const lines = readFileSync(path, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0).length;
  totals[category] = (totals[category] ?? 0) + lines;
  return { path, category, nonblankLines: lines };
});
log(
  JSON.stringify(
    {
      method:
        "v1: tracked UTF-8 nonblank physical lines; no generated/dependency/config files in manifest",
      files,
      totals,
    },
    null,
    2,
  ),
);

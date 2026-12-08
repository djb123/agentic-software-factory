// Proposed measurement only; see README.md. Run after compiling into .cache.
import process from "node:process";
import { performance } from "node:perf_hooks";
import { URL } from "node:url";
import { log } from "node:console";
const target = process.argv[2];
if (target !== "candidate" && target !== "empty")
  throw new Error("Select candidate or empty import target.");
const output = new URL(
  "../../../.cache/candidate-a-measure/experiments/effect-bakeoff/",
  import.meta.url,
);
// Identical fixture/instrumentation preload for both targets. No candidate
// module is imported before the measured boundary in either process.
await import(new URL("shared/fixtures.js", output).href);
const rssBefore = process.memoryUsage().rss;
const before = performance.now();
await import(
  target === "candidate"
    ? new URL("conventional/workflow.js", output).href
    : new URL("./empty.mjs", import.meta.url).href
);
const importMs = performance.now() - before;
const rssAfter = process.memoryUsage().rss;
log(
  JSON.stringify({
    target,
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    nodeFlags: process.execArgv,
    gc: "no forced GC",
    importMs,
    rssBefore,
    rssAfter,
    rssDelta: rssAfter - rssBefore,
  }),
);

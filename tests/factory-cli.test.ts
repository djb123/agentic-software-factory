import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import manifest from "../package.json" with { type: "json" };
import type { InteractionEvent } from "../src/cli/controller.js";
import { candidate, event } from "./fixtures/factory-cli.js";

const root = fileURLToPath(new URL("../", import.meta.url));
let scratch: string;
let entry: string;

beforeAll(() => {
  const cache = join(root, ".cache");
  mkdirSync(cache, { recursive: true });
  scratch = mkdtempSync(join(cache, "factory-test-"));
  const dist = join(scratch, "dist");
  const build = spawnSync(
    process.execPath,
    [
      join(root, "node_modules/typescript/bin/tsc"),
      "-p",
      "tsconfig.build.json",
      "--outDir",
      dist,
    ],
    { cwd: root, encoding: "utf8", timeout: 20_000 },
  );
  if (build.status !== 0)
    throw new Error(build.error?.message ?? build.stdout + build.stderr);
  copyFileSync(join(root, "package.json"), join(scratch, "package.json"));
  entry = join(dist, "cli/main.js");
}, 25_000);

afterAll(() => {
  if (scratch) rmSync(scratch, { recursive: true });
});

// Drive the same native Node executable through its TTY branch without
// a platform PTY dependency, external tools, or a production test flag.
const terminal =
  "data:text/javascript," +
  encodeURIComponent(`
  Object.defineProperty(process.stdin, "isTTY", { value: true });
  Object.defineProperty(process.stdout, "isTTY", { value: true });
`);
const childEnv = { NO_COLOR: "1", OPENSSL_CONF: process.env.OPENSSL_CONF };

function run(args: string[], input: string | Buffer = "", tty = false) {
  const result = spawnSync(
    process.execPath,
    [...(tty ? ["--import", terminal] : []), entry, ...args],
    { cwd: scratch, input, env: childEnv, encoding: "utf8", timeout: 5000 },
  );
  if (result.error) throw result.error;
  return result;
}

function script(events: InteractionEvent[] = []) {
  return JSON.stringify({ schemaVersion: 1, events });
}

function messages(stdout: string): unknown[] {
  return stdout
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as unknown);
}

describe("compiled factory executable", () => {
  it("welcomes users and prints help and version without color", () => {
    const welcome = run([]);
    expect(welcome.status).toBe(0);
    expect(welcome.stderr).toBe("");
    expect(welcome.stdout.split("\n").slice(0, 7)).toEqual([
      "       )    )              AGENTIC SOFTWARE FACTORY",
      `      ||   ||              v${manifest.version}`,
      "   ___||___||___           SIMULATION MODE",
      "  /____________/|",
      " |  []  []  [] | |         Ideas in.",
      " |  []  []  __ | /         Quality software out.",
      " |_________|__||/",
    ]);
    expect(welcome.stdout).toContain(
      "SIMULATION ONLY - local fixtures; no provider, GitHub write, or execution.",
    );
    expect(welcome.stdout).toContain("factory refine 42@r1");
    expect(welcome.stdout).not.toContain("\x1b");
    expect(run(["--help"]).stdout).toBe(welcome.stdout);
    expect(run(["-v"]).stdout).toMatch(
      /^factory \d+\.\d+\.\d+ \(simulation only\)\n$/u,
    );
  });

  it("diagnoses local readiness, not accounts or providers", () => {
    expect(run(["doctor"]).stdout).toContain(
      "auth: not checked; no credentials inspected",
    );
    const result = run(["doctor", "--json"]);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(messages(result.stdout)).toEqual([
      expect.objectContaining({
        simulation: true,
        type: "doctor",
        runtime: expect.objectContaining({
          compatible: true,
          npm: "not checked",
        }),
        fixtures: ["idea", "42", "42@r1"],
        unavailable: expect.objectContaining({
          ui: "not implemented",
          execution: "not enabled",
        }),
      }),
    ]);
  });

  it.each([
    ["ui"],
    ["refine"],
    ["refine", "999-\x1b[31mprivate"],
    ["discover", "--headless=yes"],
    ["doctor", "--json", "--json"],
    ["--unknown-\x1b[31mprivate"],
  ])(
    "rejects unsupported or malformed invocation %j without echoing it",
    (...args) => {
      const result = run(args);
      expect(result.status).toBe(2);
      expect(result.stdout).toBe("");
      expect(result.stderr).toMatch(/Factory simulation: .+/u);
      expect(result.stderr).not.toContain("\x1b");
      expect(result.stderr).not.toContain("private");
    },
  );

  it("does not start an interactive session on a pipe", () => {
    const result = run(["discover"], "draft\n");
    expect(result.status).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Use --headless");
  });

  it.each([
    { input: "", reason: "Pass a version 1 JSON script" },
    { input: "{private", reason: "Malformed JSON" },
    { input: Buffer.from([0x31, 0xff]), reason: "valid UTF-8" },
    { input: " ".repeat(32_769), reason: "32768 bytes" },
    {
      input: script(Array.from({ length: 49 }, () => event(0, "status"))),
      reason: "48 events",
    },
    {
      input: script([event(0, "status", {}, -1)]),
      reason: "requires expectedRevision",
    },
  ])("rejects bad headless input: $reason", ({ input, reason }) => {
    const result = run(["discover", "--headless"], input);
    expect(result.status).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(reason);
    expect(result.stderr).not.toContain("private");
  });

  it("bounds how long an open stdin pipe can wait for EOF", async () => {
    const result = await new Promise<{ code: number | null; stderr: string }>(
      (resolve, reject) => {
        const child = spawn(
          process.execPath,
          [entry, "discover", "--headless"],
          {
            env: childEnv,
            timeout: 8000,
          },
        );
        let stderr = "";
        child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
          stderr += chunk;
        });
        child.on("error", reject);
        child.on("close", (code) => resolve({ code, stderr }));
      },
    );
    expect(result).toMatchObject({
      code: 2,
      stderr: expect.stringContaining("Timed out"),
    });
  }, 10_000);

  it.each([
    { args: ["discover"], operation: "create", issueId: "created-1" },
    { args: ["refine", "42"], operation: "update", issueId: "42" },
  ])(
    "replays deterministic headless $operation with explicit decisions",
    ({ args, operation, issueId }) => {
      const input = script([
        ...candidate(),
        event(6, "review"),
        event(6, "approve"),
        event(6, "authorize"),
        event(6, "publish"),
        event(6, "cancel"), // Must not replace the verified terminal result.
      ]);
      const result = run([...args, "--headless"], input);
      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(run([...args, "--headless"], input).stdout).toBe(result.stdout);
      for (const value of [
        "\x1b",
        "factory>",
        "Quality software out.",
        "content-approval",
        "publication-authorization",
      ]) {
        expect(result.stdout).not.toContain(value);
      }
      const rows = messages(result.stdout);
      expect(rows).toHaveLength(11);
      expect(rows[7]).toMatchObject({
        simulation: true,
        preview: { operation, issue: { title: "Project export" } },
      });
      expect(rows[8]).toMatchObject({ recorded: "content" });
      expect(rows[8]).not.toHaveProperty("snapshot");
      expect(rows[9]).toMatchObject({ recorded: "publication" });
      expect(rows[9]).not.toHaveProperty("snapshot");
      expect(rows[10]).toMatchObject({
        snapshot: {
          source: { system: "fixture", id: issueId, revision: "fixture-r1" },
        },
      });
    },
  );

  it("stops after verifying a zero-question approved baseline", () => {
    const result = run(
      ["refine", "42@r1", "--headless"],
      script([event(0, "review"), event(0, "verify"), event(0, "cancel")]),
    );
    expect(result.status).toBe(0);
    expect(messages(result.stdout)).toMatchObject([
      {
        view: {
          nextQuestion: null,
          decisions: [],
          attemptsUsed: 0,
          review: "existing-baseline",
        },
      },
      { preview: { operation: "verify" } },
      { snapshot: { source: { id: "42", revision: "r1" } } },
    ]);
  });

  it("preserves an earlier replay rejection without replacing the verified result", () => {
    const result = run(
      ["refine", "42@r1", "--headless"],
      script([
        event(1, "review"),
        event(0, "review"),
        event(0, "verify"),
        event(0, "cancel"),
      ]),
    );
    expect(result.status).toBe(1);
    const rows = messages(result.stdout);
    expect(rows).toHaveLength(4);
    expect(rows[1]).toMatchObject({ blocker: { code: "stale-revision" } });
    expect(rows.at(-1)).toMatchObject({
      snapshot: { source: { revision: "r1" } },
    });
  });

  it("rejects stale revision input without restamping and preserves the deferred blocker", () => {
    const result = run(
      ["discover", "--headless"],
      script([
        event(0, "defer", {
          questionId: "a-access",
          reason: "private diagnostic value",
        }),
        event(0, "revisit", { questionId: "a-access" }),
      ]),
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    expect(result.stdout).not.toContain("private diagnostic value");
    expect(messages(result.stdout)[2]).toMatchObject({
      ok: false,
      blocker: { code: "stale-revision" },
      view: {
        expected: { revision: 1 },
        blockers: expect.arrayContaining([
          expect.objectContaining({ code: "deferred-decision" }),
        ]),
      },
    });
  });

  it("cancels without applying the rest of a replay", () => {
    const result = run(
      ["discover", "--headless"],
      script([event(0, "cancel"), event(1, "status")]),
    );
    expect(result.status).toBe(130);
    const rows = messages(result.stdout);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({
      view: { review: "cancelled", pending: null },
    });
  });

  it.each([["discover"], ["refine", "42"]])(
    "runs an interactive interview: %j",
    (...args) => {
      const result = run(
        args,
        [
          "discuss a-access",
          "answer a-access members",
          "answer b-fields summary",
          "say c-empty Header row only",
          "say d-name export<U+001B>\x1b[31m<U+202E>\u202e.csv",
          "draft",
          "review",
          "approve",
          "authorize",
          "publish",
          "",
        ].join("\n"),
        true,
      );
      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(result.stdout).toContain("Why: Access changes");
      expect(result.stdout).toContain("assumption: Most summaries are small.");
      expect(result.stdout).toContain("EXACT SYNTHETIC REVIEW");
      expect(result.stdout).toContain(
        "export<<U+001B><U+001B>[31m<<U+202E><U+202E>.csv",
      );
      expect(result.stdout).toContain(
        '"statement": "Downloaded filename: export<<U+001B>\\u001b[31m<<U+202E><U+202E>.csv"',
      );
      expect(result.stdout).not.toContain("\x1b");
      expect(result.stdout).not.toContain("\u202e");
      expect(result.stdout).toContain("Verified synthetic snapshot");
    },
  );

  it("goes straight to interactive baseline review without a question", () => {
    const result = run(["refine", "42@r1"], "review\nverify\n", true);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("No interview needed");
    expect(result.stdout).not.toContain("Question [");
    expect(result.stdout).toContain("EXACT SYNTHETIC REVIEW | verify");
  });

  it("does not interpret an unterminated protected action on interactive EOF", () => {
    const result = run(["refine", "42@r1"], "review\nverify", true);
    expect(result.status).toBe(130);
    expect(result.stdout).toContain("Cancelled simulation");
    expect(result.stdout).not.toContain("Verified synthetic snapshot");
  });

  it("handles interactive SIGINT while waiting for a response", async () => {
    const result = await new Promise<{ code: number | null; stdout: string }>(
      (resolve, reject) => {
        const child = spawn(
          process.execPath,
          ["--import", terminal, entry, "discover"],
          {
            env: childEnv,
            timeout: 5000,
          },
        );
        let stdout = "";
        child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
          const wasWaiting = stdout.includes("factory>");
          stdout += chunk;
          if (!wasWaiting && stdout.includes("factory>")) child.kill("SIGINT");
        });
        child.on("error", reject);
        child.on("close", (code) => resolve({ code, stdout }));
      },
    );
    expect(result).toMatchObject({
      code: 130,
      stdout: expect.stringContaining("Cancelled simulation"),
    });
  });
});

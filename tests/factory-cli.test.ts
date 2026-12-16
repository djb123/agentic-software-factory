import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import manifest from "../package.json" with { type: "json" };
import { openInteraction } from "../src/cli/controller.js";
import type { InteractionEvent } from "../src/cli/controller.js";
import { scenario } from "../src/cli/fixtures.js";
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

function run(
  args: string[],
  input: string | Buffer = "",
  tty = false,
  preload?: string,
  env: NodeJS.ProcessEnv = childEnv,
) {
  const result = spawnSync(
    process.execPath,
    [
      ...(tty ? ["--import", terminal] : []),
      ...(preload ? ["--import", preload] : []),
      entry,
      ...args,
    ],
    { cwd: scratch, input, env, encoding: "utf8", timeout: 5000 },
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

const guidedAnswers = ["2", "1", "Header row only", "summary.csv", "draft"];

function terminalInput(...lines: string[]) {
  return lines.join("\n") + "\n";
}

function colorCapability(hasColors: boolean) {
  return (
    "data:text/javascript," +
    encodeURIComponent(
      `Object.defineProperty(process.stdout, "hasColors", { value: () => ${hasColors} });`,
    )
  );
}

// Exercise failures through the compiled CLI with the real controller, replacing
// only the in-memory issue adapter for this child process.
function faultAtPublication(failure: "conflict" | "read-back") {
  const url = pathToFileURL(join(dirname(entry), "fixtures.js")).href;
  const source = `
    export * from ${JSON.stringify(url + "?original")};
    import { scenario as original } from ${JSON.stringify(url + "?original")};
    export function scenario(...args) {
      const fixture = original(...args);
      const adapter = fixture.adapter;
      const write = adapter.write;
      adapter.write = (request) => {
        process.stderr.write("fixture write called\\n");
        return ${failure === "conflict" ? '{ status: "conflict" }' : "write(request)"};
      };
      if (${failure === "read-back"}) adapter.readIssue = () => null;
      return fixture;
    }
  `;
  return (
    "data:text/javascript," +
    encodeURIComponent(`
    import { registerHooks } from "node:module";
    registerHooks({
      load(url, context, nextLoad) {
        if (url === ${JSON.stringify(url)})
          return { format: "module", source: ${JSON.stringify(source)}, shortCircuit: true };
        return nextLoad(url, context);
      }
    });
  `)
  );
}

describe("compiled factory executable", () => {
  it("welcomes users and prints help and version without color", () => {
    const welcome = run([]);
    expect(welcome.status).toBe(0);
    expect(welcome.stderr).toBe("");
    expect(welcome.stdout.split("\n").slice(0, 8)).toEqual([
      "",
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
    expect(welcome.stdout).toContain("factory refine <issue>");
    expect(welcome.stdout).toContain("factory demo");
    expect(welcome.stdout).toMatch(/\n\n$/u);
    expect(welcome.stdout).not.toContain("\x1b");
    expect(run(["--help"]).stdout).toBe(welcome.stdout);
    expect(run(["-v"]).stdout).toMatch(
      /^factory \d+\.\d+\.\d+ \(simulation only\)\n$/u,
    );
  });

  it("diagnoses local readiness, not accounts or providers", () => {
    expect(run(["doctor"]).stdout).toContain("credentials were not checked");
    expect(run(["doctor"]).stdout).toContain("Not checked: npm");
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
        ui: expect.stringContaining("checked on factory ui launch"),
        unavailable: expect.objectContaining({
          execution: "not enabled",
        }),
      }),
    ]);
  });

  it("distinguishes an unsupported Node runtime from tools it did not check", () => {
    const reportedVersion =
      "data:text/javascript," +
      encodeURIComponent(
        'Object.defineProperty(process.versions, "node", { value: "26.0.0" });',
      );
    const result = run(["doctor"], "", false, reportedVersion);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      "Needs attention: Node 26.0.0; use Node 24 LTS",
    );
    expect(result.stdout).toContain("nvm use");
    expect(result.stdout).toContain("Not checked: npm");
  });

  it.each([
    ["ui", "--headless"],
    ["refine"],
    ["refine", "999-\x1b[31mprivate", "--headless"],
    ["demo", "--headless"],
    ["demo", "not-a-sample"],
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

  it.each([["discover"], ["demo"], ["demo", "idea"]])(
    "does not start a guided session on a pipe: %j",
    (...args) => {
      const result = run(args, "draft\n");
      expect(result.status).toBe(2);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("--headless");
    },
  );

  it("keeps real idea intake local, including empty input, without substituting a sample", () => {
    const idea = "Build a \x1b[31mneighborhood tool library";
    const result = run(["discover"], `\n${idea}\n`, true);
    expect(result.status).toBe(3);
    expect(result.stderr).toBe("");
    expect(result.stdout).toMatch(/^What would you like to build\?/u);
    expect(result.stdout).toContain("No sample will be substituted");
    expect(result.stdout).toContain(
      "No questions or specification were generated. Nothing was saved or sent.",
    );
    expect(result.stdout).toContain("factory demo");
    expect(result.stdout).not.toMatch(/CSV|tool library/u);
    expect(result.stdout).not.toContain("\x1b");
    const closed = run(["discover"], "\n", true);
    expect(closed.status).toBe(130);
    expect(closed.stdout).not.toMatch(
      /CSV|No questions or specification were generated/u,
    );
  });

  it.each(["12345", "42", "42@r1", "owner/repo#52\x1b[31m"])(
    "does not look up or substitute an example for real refinement %s",
    (id) => {
      const result = run(["refine", id], "review\n", true);
      expect(result.status).toBe(3);
      expect(result.stdout).toContain("No issue was looked up or changed");
      expect(result.stdout).toContain("factory demo");
      expect(result.stdout).not.toMatch(/CSV|owner\/repo|Demo>/u);
      expect(result.stdout).not.toContain("\x1b");
      expect(result.stderr).toBe("");
    },
  );

  it("opens an explicit numbered menu and never selects a sample on empty or invalid input", () => {
    const result = run(["demo"], "\n9\n4\n", true);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(
      "1. New idea example\n  2. Incomplete issue\n  3. Approved baseline\n  4. Exit",
    );
    expect(
      result.stdout.match(/Nothing is selected by default/gu),
    ).toHaveLength(2);
    expect(result.stdout).not.toContain("Who may export");
    expect(run(["demo"], "", true).status).toBe(130);
    expect(run(["demo"], "cancel\n1\n", true).status).toBe(130);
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
      expect(
        run(
          ["demo", operation === "create" ? "idea" : "42", "--headless"],
          input,
        ),
      ).toMatchObject({
        status: result.status,
        stdout: result.stdout,
        stderr: result.stderr,
      });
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
    expect(
      run(
        ["demo", "42@r1", "--headless"],
        script([event(0, "review"), event(0, "verify"), event(0, "cancel")]),
      ),
    ).toMatchObject({ status: 0, stdout: result.stdout, stderr: "" });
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

  it.each([
    ["demo", "idea"],
    ["demo", "42"],
  ])("runs an interactive interview: %j", (...args) => {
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
    expect(result.stdout).toContain("Assumption: Most summaries are small.");
    expect(result.stdout).toContain("EXACT SYNTHETIC REVIEW");
    expect(result.stdout).toContain(
      "export<<U+001B><U+001B>[31m<<U+202E><U+202E>.csv",
    );
    expect(result.stdout).toContain(
      '"statement": "Downloaded filename: export<<U+001B>\\u001b[31m<<U+202E><U+202E>.csv"',
    );
    expect(result.stdout).not.toContain("\x1b");
    expect(result.stdout).not.toContain("\u202e");
    expect(result.stdout).toContain(
      "Simulated publication completed and verified",
    );
  });

  it("goes straight to interactive baseline review without a question", () => {
    const result = run(["demo"], "3\nreview\ncontext\nverify\n", true);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("No interview needed");
    expect(result.stdout).not.toMatch(
      /Question \[|decisions answered|Who may export/u,
    );
    expect(result.stdout).toContain(
      "Operation: Verify the approved sample (no write)",
    );
    expect(result.stdout).toContain(
      "Evidence and assumptions for this specification",
    );
    expect(result.stdout).toContain(
      "Approved sample verified. Nothing was written.",
    );
  });

  it("shows evidence on demand without changing the review revision or approval gates", () => {
    const result = run(
      ["demo", "idea"],
      terminalInput(
        ...guidedAnswers,
        "review",
        "status",
        "context",
        "status",
        "authorize",
        "approve",
        "context",
        "publish",
        "authorize",
        "context",
        "status",
        "publish",
      ),
      true,
    );
    expect(result.status).toBe(0);
    expect(result.stderr).toContain(
      "Type approve to accept the reviewed content first",
    );
    expect(result.stderr).toContain(
      "Type authorize to separately allow the simulated write first",
    );
    const [review, context] = result.stdout.split(
      "Evidence and assumptions for this specification",
    );
    expect(review).toContain(
      "Type context to see the evidence and assumptions behind this review.",
    );
    expect(review).not.toContain("Most summaries are small.");
    expect(context).toContain(
      "Known: The summary already calculates project totals.",
    );
    expect(context).toContain("Assumption: Most summaries are small.");
    expect(context).toContain(
      "From the request: The request suggests reusing the filename.",
    );
    expect(result.stdout.match(/Revision 6 \| content-review/gu)).toHaveLength(
      3,
    );
    expect(result.stdout.match(/EXACT SYNTHETIC REVIEW/gu)).toHaveLength(1);
    expect(
      result.stdout.match(/Evidence and assumptions for this specification/gu),
    ).toHaveLength(3);
    expect(result.stdout).not.toContain("Decision reopened.");
    expect(result.stdout).toContain(
      "Simulated publication completed and verified",
    );
  });

  it("does not show context from a review after a decision changes", () => {
    const result = run(
      ["demo", "idea"],
      terminalInput(
        ...guidedAnswers,
        "review",
        "context",
        "say d-name revised.csv",
        "context",
        "cancel",
      ),
      true,
    );
    expect(result.status).toBe(130);
    expect(result.stderr).toBe("");
    expect(
      result.stdout.match(/Evidence and assumptions for this specification/gu),
    ).toHaveLength(1);
    expect(result.stdout).toContain("No question or review is open.");
  });

  it.each([
    { menu: "1", fixture: "idea" },
    { menu: "2", fixture: "42" },
  ] as const)(
    "renders the exact controller review from numbered and free-form answers for $fixture",
    ({ menu, fixture }) => {
      const controller = openInteraction(scenario(fixture));
      for (const step of candidate())
        expect(controller.perform(step).blocker).toBeUndefined();
      const { preview } = controller.perform(event(6, "review"));
      expect(preview).toBeDefined();

      const result = run(
        ["demo"],
        terminalInput(menu, "", "8", ...guidedAnswers, "review", "cancel"),
        true,
      );
      expect(result.status).toBe(130);
      expect(result.stderr).toBe("");
      expect(result.stdout).toContain("[1] Owners only (recommended)");
      expect(result.stdout).toContain("[2] All project members");
      expect(result.stdout).toContain("Nothing selected");
      expect(result.stdout).toContain("That number isn't a choice");
      expect(result.stdout.match(/Selected:/gu)).toHaveLength(4);
      const [guided, reviewed] = result.stdout.split("EXACT SYNTHETIC REVIEW");
      expect(guided).not.toMatch(
        /a-access|Revision|unresolved-decision|Most summaries are small/u,
      );
      expect(reviewed).toContain(
        `Title: ${preview?.issue.title}\nBody:\n${preview?.issue.body}\n\nNext:`,
      );
      expect(reviewed).toContain(
        "Who may export the project summary? — All project members",
      );
      expect(reviewed).not.toContain("Content approved.");
      if (fixture === "42") {
        expect(reviewed).toContain(
          "Target and source: example/product | fixture issue 42@r2",
        );
        expect(reviewed).toContain("Compared with approved baseline: 42@r1");
        expect(reviewed).toContain(
          "Changed: Owners can download a summary. → Who can download: All project members",
        );
      }
    },
  );

  it("renders one-based questions with readable options, supporting details, and answer prompts", () => {
    const result = run(
      ["demo", "idea"],
      terminalInput("1", "1", "Header row only", "summary.csv", "cancel"),
      true,
    );
    expect(result.status).toBe(130);
    expect(result.stdout).toContain(
      [
        "DISCOVERY DEMO                       Question 1 of 4",
        "----------------------------------------------------",
        "",
        "Who may export the project summary?",
        "",
        "Access changes who can download project data.",
        "",
        "[1] Owners only (recommended)",
        "    Limits disclosure; members need to request a copy.",
        "    Keep the existing access boundary.",
        "",
        "[2] All project members",
        "    Supports collaboration; more users can copy data.",
        "",
        "[3] Provide my own answer",
      ].join("\n"),
    );
    expect(result.stdout.match(/Question [1-4] of 4/gu)).toEqual([
      "Question 1 of 4",
      "Question 2 of 4",
      "Question 3 of 4",
      "Question 4 of 4",
    ]);
    expect(result.stdout).toContain(
      "\ncontext · discuss · defer · revisit · help · cancel\n\nAnswer>",
    );
    expect(result.stdout).toContain("Write your answer in your own words.");
    expect(result.stdout).toContain("Selected: Owners only");
    expect(result.stdout).toContain("Selected: Header row only");
    expect(result.stdout).toContain("Selected: summary.csv");
  });

  it("opens the custom prompt without recording, allows returning, and escapes the eventual answer", () => {
    const result = run(
      ["demo", "idea"],
      terminalInput(
        "3",
        "",
        "back",
        "status",
        "3",
        "Consultants <team> \x1b[31m\u202e",
        "cancel",
      ),
      true,
    );
    expect(result.status).toBe(130);
    expect(result.stderr).toBe("");
    expect(result.stdout.match(/Write your own answer\./gu)).toHaveLength(2);
    expect(result.stdout).toContain("No answer recorded");
    expect(result.stdout).toContain("Revision 0 | incomplete");
    expect(result.stdout.match(/Selected:/gu)).toHaveLength(1);
    expect(result.stdout).toContain(
      "Selected: Consultants <<team> <U+001B>[31m<U+202E>",
    );
    expect(result.stdout).not.toContain("\x1b");
    expect(result.stdout).not.toContain("\u202e");
    expect(result.stdout).toMatch(
      /Selected: Consultants[^\n]+[\s\S]+Question 2 of 4/u,
    );
    const direct = run(
      ["demo", "idea"],
      terminalInput("Consultants only", "cancel"),
      true,
    );
    expect(direct.stdout).toContain("Selected: Consultants only");
    expect(direct.stdout).not.toContain("Write your own answer.");
  });

  it.each([{ input: "cancel\n" }, { input: "Unterminated answer" }])(
    "does not record a custom answer on cancellation or EOF ($input)",
    ({ input }) => {
      const result = run(["demo", "idea"], "3\n" + input, true);
      expect(result.status).toBe(130);
      expect(result.stdout).toContain("Write your own answer.");
      expect(result.stdout).not.toMatch(/Selected:|Question 2 of 4/u);
    },
  );

  it("explains that AI discussion is unavailable, shows fixture evidence, and returns to the choices", () => {
    const result = run(
      ["demo", "idea"],
      terminalInput("discuss", "1", "cancel"),
      true,
    );
    expect(result.status).toBe(130);
    expect(result.stdout).toContain(
      "Discuss: Who may export the project summary?\n\n" +
        "Interactive AI discussion is not enabled in simulation mode.\n\n" +
        "Why: Access changes who can download project data.\n\n" +
        "  Known: The summary already calculates project totals.\n\n" +
        "  Assumption: Most summaries are small.",
    );
    expect(result.stdout).toMatch(
      /No decision was recorded\.[\s\S]+Question 1 of 4[\s\S]+\[1\] Owners only \(recommended\)[\s\S]+Answer> Selected: Owners only/u,
    );
    expect(result.stdout.match(/Selected:/gu)).toHaveLength(1);
  });

  it.each(["help", "help advanced"])(
    "keeps %s contextual at the custom-answer prompt",
    (command) => {
      const result = run(
        ["demo", "idea"],
        terminalInput(
          "3",
          command,
          "back",
          "status",
          "3",
          "text cancel",
          "cancel",
        ),
        true,
      );
      expect(result.status).toBe(130);
      expect(result.stderr).toBe("");
      const help = result.stdout
        .split("Custom answer help")[1]
        ?.split("Answer>")[0];
      expect(help).toContain(
        "Type your answer and press Enter to record it as text.",
      );
      expect(help).toContain("For example: text cancel");
      expect(help).toContain(
        "back      Return to the choices without recording an answer.",
      );
      expect(help).toContain(
        "cancel    End the demo without recording an answer.",
      );
      expect(help).not.toMatch(
        /context|discuss|defer|revisit|refresh|status|publish|<id>/u,
      );
      expect(result.stdout).toContain("Revision 0 | incomplete");
      expect(result.stdout.match(/Selected:/gu)).toHaveLength(1);
      expect(result.stdout).toContain("Selected: cancel");
      expect(result.stdout).toContain("Question 2 of 4");
    },
  );

  it("adds only presentation color when supported, and respects NO_COLOR and unsupported terminals", () => {
    const args = ["demo", "idea"];
    const input = terminalInput(
      "context",
      "1",
      "1",
      "Header row only",
      "summary.csv",
      "draft",
      "review",
      "cancel",
    );
    const env = { ...childEnv, NO_COLOR: undefined, TERM: "xterm" };
    const capable = colorCapability(true);
    const color = run(args, input, true, capable, env);
    expect(color.status).toBe(130);
    expect(color.stdout).toContain("\x1b[36mDISCOVERY DEMO");
    expect(color.stdout).toContain("\x1b[36m[1]\x1b[0m Owners only");
    expect(color.stdout).toContain("\x1b[32m (recommended)");
    expect(color.stdout).toContain("\x1b[32mSelected: Owners only");
    expect(color.stdout).toContain("\x1b[33mAssumption:");
    expect(color.stdout).toContain("\x1b[2m    Limits disclosure");
    expect(color.stdout).toContain("Title: Project export\nBody:\n{");
    for (const result of [
      run(args, input, true, capable, { ...env, NO_COLOR: "" }),
      run(args, input, true, capable, { ...env, TERM: "dumb" }),
      run(args, input, true, colorCapability(false), env),
    ]) {
      expect(result.status).toBe(130);
      expect(result.stdout).toBe(stripVTControlCharacters(color.stdout));
      expect(result.stderr).toBe("");
    }

    const forced = { ...env, FORCE_COLOR: "3" };
    const unavailable = run(args, input, false, capable, forced);
    expect(unavailable.status).toBe(2);
    expect(unavailable.stderr).not.toContain("\x1b");
    const replay = run(
      ["demo", "idea", "--headless"],
      script(),
      false,
      capable,
      forced,
    );
    expect(replay.status).toBe(0);
    expect(replay.stdout).toBe(
      run(["demo", "idea", "--headless"], script()).stdout,
    );
    const doctor = run(["doctor", "--json"], "", false, capable, forced);
    expect(doctor.stdout).toBe(run(["doctor", "--json"]).stdout);
  });

  it("uses contextual evidence, deferral, numbered revisit and refresh without restoring old answers", () => {
    const result = run(
      ["demo", "idea"],
      terminalInput(
        "context",
        "discuss",
        "defer",
        "review",
        "revisit",
        "1",
        "1",
        "1",
        "Header row only",
        "summary.csv",
        "revisit",
        "1",
        "2",
        "refresh",
        "2",
        "refresh",
        "1",
        "1",
        "refresh",
        "1",
        "text 123",
        "draft",
        "review",
        "cancel",
      ),
      true,
    );
    expect(result.status).toBe(130);
    expect(result.stderr).toContain("A required decision was deferred");
    expect(result.stderr).toContain("That decision isn't ready");
    expect(result.stderr).not.toMatch(
      /deferred-decision|unavailable-question/u,
    );
    expect(
      result.stdout.match(/Assumption: Most summaries are small/gu),
    ).toHaveLength(2);
    expect(result.stdout).toContain(
      "Which decision would you like to revisit?",
    );
    expect(result.stdout).toMatch(
      /All 4 required decisions answered[\s\S]+1 of 4 required decisions answered/u,
    );
    expect(result.stdout).toContain(
      "Which summary fields may all members download?",
    );
    expect(result.stdout).toContain("[1] Totals only (recommended)");
    expect(result.stdout).toMatch(
      /Decision set aside\.[\s\S]+Question 4 of 4[\s\S]+0 of 4 required decisions answered/u,
    );
    expect(result.stdout).toMatch(
      /Question refreshed\.[\s\S]+Question 2 of 4[\s\S]+Which summary fields may all members download/u,
    );
    expect(
      result.stdout.match(/No previous answer was restored/gu),
    ).toHaveLength(2);
    const review = result.stdout.split("EXACT SYNTHETIC REVIEW")[1];
    expect(review).toContain("Fields included in a download: Totals only");
    expect(review).toContain("CSV for an empty project: 123");
    expect(review).not.toContain("Header row only");
  });

  it("asks explicitly for review, approval, authorization, and publication rather than accepting blanks or yes", () => {
    const result = run(
      ["demo", "idea"],
      terminalInput(
        ...guidedAnswers,
        "approve",
        "help",
        "review",
        "help",
        "",
        "yes",
        "authorize",
        "approve",
        "publish",
        "authorize",
        "",
        "publish",
        "cancel",
      ),
      true,
    );
    expect(result.status).toBe(0);
    expect(result.stderr).toContain(
      "Type review to see the current specification",
    );
    expect(result.stderr).toContain(
      "Type approve to accept the reviewed content first",
    );
    expect(result.stderr).toContain(
      "Type authorize to separately allow the simulated write first",
    );
    expect(result.stdout).toContain(
      "  review     See the exact title, body, and changes.",
    );
    expect(result.stdout).toContain(
      "  approve    Accept the exact reviewed content.",
    );
    expect(result.stdout).toContain(
      "  authorize  Separately allow the simulated write.",
    );
    expect(result.stdout).toContain(
      "  publish    Simulate the write and verify the result.",
    );
    expect(result.stdout.match(/Nothing selected/gu)).toHaveLength(2);
    expect(result.stdout).toMatch(
      /Content approved\. Nothing was written\.[\s\S]+Simulated write authorized\. Nothing was written\.[\s\S]+Simulated publication completed and verified/u,
    );
    expect(result.stdout).not.toContain("Cancelled simulation");
  });

  it.each([
    {
      failure: "conflict",
      message: "Nothing was written. This demo has ended.",
    },
    {
      failure: "read-back",
      message: "Stop for human reconciliation; do not retry.",
    },
  ] as const)(
    "stops the compiled guided session after $failure",
    ({ failure, message }) => {
      const result = run(
        ["demo", "idea"],
        terminalInput(
          ...guidedAnswers,
          "review",
          "approve",
          "authorize",
          "publish",
          "publish",
          "cancel",
        ),
        true,
        faultAtPublication(failure),
      );
      expect(result.status).toBe(1);
      expect(result.stderr).toBe(
        `fixture write called\n${
          failure === "conflict"
            ? "The sample changed before publication. "
            : "The simulated write could not be confirmed. "
        }${message}\n`,
      );
      expect(result.stdout).not.toMatch(
        /publication completed|Cancelled simulation|created-1/u,
      );
    },
  );

  it("keeps technical details available on request and cancels explicitly", () => {
    const result = run(
      ["demo", "idea"],
      terminalInput("status", "help", "help advanced", "cancel", "2"),
      true,
    );
    expect(result.status).toBe(130);
    expect(result.stdout).toContain("Revision 0 | incomplete");
    expect(result.stdout).toContain("Question [a-access]");
    const [grouped, advanced] = result.stdout.split("Advanced commands\n\n");
    expect(grouped).toContain(
      [
        "Understand the question:",
        "  context    See the evidence and assumptions.",
        "  discuss    Show the fixture explanation and choices (no AI discussion).",
        "",
        "Manage your decisions:",
        "  defer      Set the current question aside.",
        "  revisit    Reopen an answered or deferred decision.",
        "  refresh    Update a question affected by an earlier answer.",
        "",
        "Other commands:",
        "  status     Show technical details.",
        "  cancel     End the demo.",
      ].join("\n"),
    );
    expect(grouped).not.toContain("answer <id> <option>");
    expect(advanced).toContain("answer <id> <option>");
    expect(result.stdout).not.toContain("Selected:");
  });

  it.each([["discover"], ["demo"]])(
    "bounds interactive line size for %j",
    (...args) => {
      const result = run(args, terminalInput("x".repeat(4097)), true);
      expect(result.status).toBe(2);
      expect(result.stderr).toContain("Line exceeds 4096 bytes");
      expect(result.stdout).not.toContain("x".repeat(10));
    },
  );

  it("does not interpret an unterminated protected action on interactive EOF", () => {
    const result = run(["demo", "42@r1"], "review\nverify", true);
    expect(result.status).toBe(130);
    expect(result.stdout).toContain("Cancelled simulation");
    expect(result.stdout).not.toContain("Approved sample verified");
  });

  it("handles interactive SIGINT while waiting for a response", async () => {
    const result = await new Promise<{ code: number | null; stdout: string }>(
      (resolve, reject) => {
        const child = spawn(
          process.execPath,
          ["--import", terminal, entry, "demo", "idea"],
          {
            env: childEnv,
            timeout: 5000,
          },
        );
        let stdout = "";
        child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
          const wasWaiting = stdout.includes("Answer>");
          stdout += chunk;
          if (!wasWaiting && stdout.includes("Answer>")) child.kill("SIGINT");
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

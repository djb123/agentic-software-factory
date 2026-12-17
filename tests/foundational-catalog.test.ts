import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  foundationalSkillBudgetCeiling as ceiling,
  loadFoundationalSkillCatalog,
} from "../src/index.js";
import {
  foundationalSkillIndex,
  type FoundationalSkillEntry,
} from "../src/skills/foundational-index.js";
import { autoStory } from "./fixtures/auto-planner.js";

const repo = realpathSync(fileURLToPath(new URL("..", import.meta.url)));
const instructions = "skills/implementation/SKILL.md";
const license = "skills/implementation/LICENSE";
const qa = { id: "acceptance-verification", version: "1.0.0" };
const review = { id: "code-review", version: "1.0.0" };
const implement = { id: "implementation", version: "1.0.0" };
const reviewedIds = [
  "acceptance-verification",
  "code-review",
  "delivery",
  "implementation",
  "security-review",
  "specification",
  "ui-review",
  "ux-review",
];
const hash = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
let sandbox: string | undefined;

afterEach(() => {
  if (sandbox) rmSync(sandbox, { recursive: true, force: true });
  sandbox = undefined;
});

function tempCheckout() {
  mkdirSync(join(repo, ".cache"), { recursive: true });
  sandbox = mkdtempSync(join(repo, ".cache", "catalog-test-"));
  cpSync(join(repo, "skills"), join(sandbox, "skills"), { recursive: true });
  return sandbox;
}

function withImplementation(changes: Partial<FoundationalSkillEntry>) {
  return foundationalSkillIndex.map((entry) =>
    entry.ref.id === "implementation" ? { ...entry, ...changes } : entry,
  );
}

function load(root = repo, index?: unknown) {
  const catalog = loadFoundationalSkillCatalog(root, index);
  if (catalog.status !== "validated")
    throw new Error(JSON.stringify(catalog.reason));
  return catalog;
}

describe("reviewed foundational skill packages", () => {
  it("validates the eight exact registrations and records reviewed file identities", () => {
    const catalog = load(repo, [...foundationalSkillIndex].reverse());
    expect(catalog.knownSkills).toEqual(
      reviewedIds.map((id) => ({ id, version: "1.0.0" })),
    );
    const selection = catalog.select(
      assignment(["implement"], [implement]),
      routing([["implement", [implement]]]),
      ceiling,
    );
    expect(selection).toEqual({
      status: "selected",
      manifest: [
        {
          ref: implement,
          bytes: 2877,
          content: {
            skillSha256: hash(readFileSync(join(repo, instructions))),
            licenseSha256: hash(readFileSync(join(repo, "LICENSE"))),
          },
        },
      ],
      instructions: [
        readFileSync(join(repo, instructions), "utf8").split("\n---\n")[1],
      ],
    });
  });

  it.each([
    ["unknown authoring issue", withImplementation({ authoringIssue: 99 })],
    ["missing ID", foundationalSkillIndex.slice(1)],
    [
      "duplicate ID and version",
      [foundationalSkillIndex[0], ...foundationalSkillIndex.slice(0, -1)],
    ],
    [
      "duplicate ID with another version",
      [
        { ...foundationalSkillIndex[0], ref: { ...qa, version: "2.0.0" } },
        ...foundationalSkillIndex.slice(0, -1),
      ],
    ],
    [
      "unknown ID",
      withImplementation({ ref: { id: "unlisted", version: "1.0.0" } }),
    ],
    [
      "non-exact version",
      withImplementation({ ref: { ...implement, version: "latest" } }),
    ],
    [
      "version as path",
      withImplementation({ ref: { ...implement, version: "../1.0.0" } }),
    ],
    [
      "absolute path",
      withImplementation({ packagePath: "/untrusted/implementation" }),
    ],
    [
      "traversing path",
      withImplementation({ packagePath: "skills/../implementation" }),
    ],
    [
      "path to another package",
      withImplementation({ packagePath: "skills/security-review" }),
    ],
    ["malformed digest", withImplementation({ skillSha256: "nope" })],
    [
      "oversized context description",
      withImplementation({ contextNeeds: "x".repeat(257) }),
    ],
  ])("rejects invalid index: %s", (_name, index) => {
    expect(loadFoundationalSkillCatalog(repo, index)).toEqual({
      status: "blocked",
      reason: { code: "invalid-catalog-index" },
    });
  });

  it.each([
    ["duplicate field", "license:", "name: implementation\nlicense:"],
    ["unsupported metadata", "metadata:", "allowed-tools: Bash\nmetadata:"],
    ["non-string version", 'version: "1.0.0"', "version: 1"],
    [
      "unsupported author syntax",
      "author: Agentic Software Factory contributors",
      "author: &author Factory",
    ],
    [
      "YAML implicit description",
      "description: Implement an approved software feature, bug fix, or refactor in an existing codebase. Deliver a scoped change with behavior and regression evidence; use for building, not independent review.",
      "description: true",
    ],
    ["missing description", "description: ", "about: "],
    ["mismatched name", "name: implementation", "name: security-review"],
    ["mismatched version", 'version: "1.0.0"', 'version: "2.0.0"'],
    ["wrong license", "license: Apache-2.0", "license: MIT"],
  ])("rejects %s independently of the file hash", (_name, from, to) => {
    const root = tempCheckout();
    const changed = Buffer.from(
      readFileSync(join(root, instructions), "utf8").replace(from, to),
    );
    writeFileSync(join(root, instructions), changed);
    expect(
      loadFoundationalSkillCatalog(
        root,
        withImplementation({ skillSha256: hash(changed) }),
      ),
    ).toEqual({
      status: "blocked",
      reason: {
        code: "invalid-frontmatter",
        skillId: "implementation",
        file: "SKILL.md",
      },
    });
  });

  it.each([
    "[oracle](../../docs/foundational-skill-scenarios.md)",
    "[oracle]: hidden.md",
    "<https://example.test>",
    "Read references/extra.md.",
    "Read docs/foundational-skill-scenarios.md.",
    "Read ../extra.md.",
    "Read /extra.md.",
  ])("rejects unsupported references: %s", (reference) => {
    const root = tempCheckout();
    const path = join(root, instructions);
    const changed = Buffer.from(
      `${readFileSync(path, "utf8")}\n${reference}\n`,
    );
    writeFileSync(path, changed);
    const result = loadFoundationalSkillCatalog(
      root,
      withImplementation({ skillSha256: hash(changed) }),
    );
    expect(result).toEqual({
      status: "blocked",
      reason: {
        code: "unsupported-instruction-reference",
        skillId: "implementation",
        file: "SKILL.md",
      },
    });
    expect(JSON.stringify(result)).not.toContain(reference);
  });

  it.each([instructions, license])("rejects missing %s", (file) => {
    const root = tempCheckout();
    rmSync(join(root, file));
    expect(loadFoundationalSkillCatalog(root)).toMatchObject({
      status: "blocked",
      reason: { code: "invalid-package-inventory", skillId: "implementation" },
    });
  });

  it.each([
    [instructions, Buffer.from("tampered instructions"), "content-mismatch"],
    [license, Buffer.from("incorrect license"), "content-mismatch"],
    [instructions, Buffer.from([0xc0, 0xaf]), "invalid-utf8"],
    [license, Buffer.from([0xc0, 0xaf]), "invalid-utf8"],
    [instructions, Buffer.alloc(4097, "x"), "package-file-too-large"],
    [license, Buffer.alloc(12289, "x"), "package-file-too-large"],
  ] as const)("rejects %s with %s as %s", (file, bytes, code) => {
    const root = tempCheckout();
    writeFileSync(join(root, file), bytes);
    expect(loadFoundationalSkillCatalog(root)).toEqual({
      status: "blocked",
      reason: { code, skillId: "implementation", file: file.split("/").at(-1) },
    });
  });

  it("rejects additional files within a package even when unreferenced", () => {
    const root = tempCheckout();
    writeFileSync(
      join(root, "skills/implementation/oracle.md"),
      "inert oracle",
    );
    expect(loadFoundationalSkillCatalog(root)).toMatchObject({
      status: "blocked",
      reason: { code: "invalid-package-inventory" },
    });
  });

  it.each(["skills", "skills/implementation", instructions, license])(
    "does not follow symlinked %s",
    (entry) => {
      const root = tempCheckout();
      const path = join(root, entry);
      const target = join(root, "outside-skill-tree");
      renameSync(path, target);
      symlinkSync(target, path);
      expect(loadFoundationalSkillCatalog(root)).toMatchObject({
        status: "blocked",
        reason: {
          code:
            entry === "skills"
              ? "invalid-catalog-root"
              : "invalid-package-inventory",
        },
      });
    },
  );

  it("rejects a noncanonical or symlinked checkout root without using it", () => {
    const root = tempCheckout();
    const link = join(root, "other-checkout");
    symlinkSync(repo, link);
    for (const path of [link, `${root}/.`, "relative"]) {
      expect(loadFoundationalSkillCatalog(path)).toEqual({
        status: "blocked",
        reason: { code: "invalid-catalog-root" },
      });
    }
  });

  it("rejects a special file at a reviewed path without opening it", () => {
    const root = tempCheckout();
    const path = join(root, instructions);
    rmSync(path);
    execFileSync("mkfifo", [path]);
    expect(loadFoundationalSkillCatalog(root)).toMatchObject({
      status: "blocked",
      reason: { code: "invalid-package-inventory" },
    });
  });

  it("rejects a hard link even with the expected bytes", () => {
    const root = tempCheckout();
    const path = join(root, instructions);
    const target = join(root, "outside-skill-tree");
    renameSync(path, target);
    linkSync(target, path);
    expect(loadFoundationalSkillCatalog(root)).toMatchObject({
      status: "blocked",
      reason: { code: "unreadable-package-file" },
    });
  });
});

function assignment(
  ids: readonly string[],
  skills: readonly (typeof implement)[],
) {
  return {
    responsibilities: ids.map((id) => ({
      id,
      evidenceIds: [],
      criterionIds: [],
    })),
    skills,
  };
}

function routing(
  entries: readonly (readonly [string, readonly (typeof implement)[]])[],
) {
  return autoStory().routing.map((route) => ({
    ...route,
    skills: entries.find(([id]) => id === route.responsibilityId)?.[1] ?? [],
  }));
}

describe("bounded instruction selection", () => {
  it.each([
    ["ui-review", "ux-review"],
    ["ux-review", "ui-review"],
  ])("selects only %s on its own route, never on %s", (id, other) => {
    const catalog = load();
    const ref = { id, version: "1.0.0" };
    const file = readFileSync(join(repo, "skills", id, "SKILL.md"));
    const body = file.toString("utf8").split("\n---\n")[1] ?? "";
    const bytes = Buffer.byteLength(body);
    const budget = { maxSkills: 1, maxBytes: bytes };
    const task = assignment([id], [ref]);
    const routes = routing([[id, [ref]]]);
    expect(ceiling).toEqual({ maxSkills: 2, maxBytes: 8192 });
    expect(catalog.select(task, routes, budget)).toEqual({
      status: "selected",
      instructions: [body],
      manifest: [
        {
          ref,
          bytes,
          content: {
            skillSha256: hash(file),
            licenseSha256: hash(readFileSync(join(repo, "LICENSE"))),
          },
        },
      ],
    });
    expect(
      catalog.select(task, routes, { ...budget, maxBytes: bytes - 1 }),
    ).toEqual({
      status: "blocked",
      reason: { code: "skill-budget-exceeded", resource: "bytes" },
    });
    expect(
      catalog.select(
        assignment([other], [ref]),
        routing([[other, [ref]]]),
        ceiling,
      ),
    ).toEqual({
      status: "blocked",
      reason: { code: "irrelevant-skill", skillId: id },
    });
  });

  const pair = assignment(["code-review", "qa"], [review, qa]);
  const pairRoutes = routing([
    ["code-review", [review]],
    ["qa", [qa]],
  ]);

  it("selects in stable ID order with exactly the required bodies at the byte and count limits", () => {
    const catalog = load();
    const budget = { maxBytes: 5633, maxSkills: 2 };
    const selected = catalog.select(pair, pairRoutes, budget);
    expect(selected.status).toBe("selected");
    if (selected.status !== "selected") return;
    expect(selected.manifest.map(({ ref, bytes }) => [ref.id, bytes])).toEqual([
      ["acceptance-verification", 2833],
      ["code-review", 2800],
    ]);
    expect(selected.instructions[0]).toContain(
      "# QA and acceptance verification",
    );
    expect(selected.instructions[1]).toContain("# Independent code review");
    expect(JSON.stringify(selected.manifest)).not.toContain(
      "## Inputs and boundaries",
    );
    expect(
      catalog.select(
        assignment(["qa", "code-review"], [qa, review]),
        [...pairRoutes].reverse(),
        budget,
      ),
    ).toEqual(selected);
    expect(
      catalog.select(pair, pairRoutes, {
        ...budget,
        maxBytes: budget.maxBytes - 1,
      }),
    ).toEqual({
      status: "blocked",
      reason: { code: "skill-budget-exceeded", resource: "bytes" },
    });
    expect(
      catalog.select(pair, pairRoutes, { ...budget, maxSkills: 1 }),
    ).toEqual({
      status: "blocked",
      reason: { code: "skill-budget-exceeded", resource: "count" },
    });
  });

  it("deduplicates identical refs across compatible relevant routes", () => {
    const index = foundationalSkillIndex.map((entry) =>
      entry.ref.id === review.id
        ? { ...entry, relevantResponsibilities: ["code-review", "qa"] }
        : entry,
    );
    const selected = load(repo, index).select(
      assignment(["code-review", "qa"], [review]),
      routing([
        ["code-review", [review]],
        ["qa", [review]],
      ]),
      { maxSkills: 1, maxBytes: 2800 },
    );
    expect(selected).toMatchObject({
      status: "selected",
      manifest: [{ ref: review, bytes: 2800 }],
    });
  });

  it("counts UTF-8 bytes rather than UTF-16 code units and snapshots validated bytes", () => {
    const root = tempCheckout();
    const path = join(root, instructions);
    const suffix = "Café ☕\n";
    const changed = Buffer.from(readFileSync(path, "utf8") + suffix);
    writeFileSync(path, changed);
    const index = withImplementation({ skillSha256: hash(changed) });
    const catalog = load(root, index);
    const build = assignment(["implement"], [implement]);
    const routes = routing([["implement", [implement]]]);
    const bytes = 2877 + 10;
    // Selection uses its validated in-memory snapshot; a new load sees the change.
    writeFileSync(path, "different content");
    expect(
      catalog.select(build, routes, { maxSkills: 1, maxBytes: bytes }),
    ).toMatchObject({ status: "selected", manifest: [{ bytes }] });
    expect(
      catalog.select(build, routes, {
        maxSkills: 1,
        maxBytes: 2877 + suffix.length,
      }),
    ).toMatchObject({
      status: "blocked",
      reason: { code: "skill-budget-exceeded" },
    });
    expect(loadFoundationalSkillCatalog(root, index)).toMatchObject({
      status: "blocked",
      reason: { code: "content-mismatch" },
    });
  });

  it.each([
    undefined,
    { maxSkills: 0, maxBytes: 8192 },
    { maxSkills: 3, maxBytes: 8192 },
    { maxSkills: 2, maxBytes: 0 },
    { maxSkills: 2, maxBytes: 8193 },
    { maxSkills: 1.5, maxBytes: 4000 },
    { maxSkills: 2, maxBytes: Infinity },
    { maxSkills: 2, maxBytes: 8192, bypass: true },
  ])("rejects an invalid budget: %j", (budget) => {
    expect(load().select(pair, pairRoutes, budget)).toEqual({
      status: "blocked",
      reason: { code: "invalid-skill-budget" },
    });
  });

  it.each([
    { ...qa, version: "2.0.0" },
    { id: "fixture-oracle", version: "1.0.0" },
  ])("does not fall back for unknown exact ref %j", (ref) => {
    expect(
      load().select(
        assignment(["qa"], [ref]),
        routing([["qa", [ref]]]),
        ceiling,
      ),
    ).toEqual({ status: "blocked", reason: { code: "missing-skill-version" } });
  });

  it("rejects conflicting required versions instead of picking one", () => {
    expect(
      load().select(
        pair,
        routing([
          ["code-review", [{ ...qa, version: "2.0.0" }]],
          ["qa", [qa]],
        ]),
        ceiling,
      ),
    ).toEqual({
      status: "blocked",
      reason: { code: "conflicting-skill-versions" },
    });
  });

  it("checks relevance to the responsibility that requires the skill, even in a combined assignment", () => {
    expect(
      load().select(
        assignment(["code-review", "qa"], [review]),
        routing([
          ["code-review", [review]],
          ["qa", [review]],
        ]),
        ceiling,
      ),
    ).toEqual({
      status: "blocked",
      reason: { code: "irrelevant-skill", skillId: "code-review" },
    });
  });

  it.each(
    [
      [],
      [qa],
      [qa, review, implement],
      [qa, { ...review, version: "2.0.0" }],
      [qa, qa],
    ].map((skills) => ({ skills })),
  )(
    "rejects changed, duplicated or missing planned refs $skills",
    ({ skills }) => {
      expect(
        load().select(
          assignment(["code-review", "qa"], skills),
          pairRoutes,
          ceiling,
        ),
      ).toEqual({
        status: "blocked",
        reason: { code: "planned-skills-mismatch" },
      });
    },
  );

  it("requires a trusted route for each responsibility and allows one with no skill", () => {
    const catalog = load();
    const design = assignment(["technical-design"], []);
    expect(catalog.select(design, [], ceiling)).toEqual({
      status: "blocked",
      reason: { code: "invalid-skill-routing" },
    });
    expect(catalog.select(design, routing([]), ceiling)).toEqual({
      status: "selected",
      manifest: [],
      instructions: [],
    });
  });
});

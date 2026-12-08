import { randomUUID } from "node:crypto";
import {
  access,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { command } from "./command.ts";
import { evaluateLifecycle } from "./lifecycle.ts";

export type Capability = "verified" | "failed" | "unverified";
export interface Observation {
  profile: string;
  test: string;
  expected: "allowed" | "denied";
  actual: "allowed" | "denied" | "unknown";
  status: Capability;
}

/** No inherited settings, auth, proxy variables, hooks or model calls. */
export function fixtureEnvironment(root: string): NodeJS.ProcessEnv {
  return {
    HOME: join(root, "home"),
    CODEX_HOME: join(root, "codex"),
    TMPDIR: join(root, "scratch"),
    OPENSSL_CONF: "/dev/null",
    PATH: `${dirname(process.execPath)}:/usr/bin:/bin`,
  };
}

export function profileConfig(root: string): string {
  return ["reviewer", "builder"]
    .map(
      (role) => `
[permissions.${role}.filesystem]
":root" = "deny"
":minimal" = "read"
":slash_tmp" = "deny"
${JSON.stringify(process.execPath)} = "read"
${JSON.stringify(join(root, "scratch"))} = "write"
[permissions.${role}.filesystem.":workspace_roots"]
"." = "${role === "builder" ? "write" : "read"}"
".git" = "read"
".agents" = "read"
"AGENTS.md" = "read"
".codex" = "deny"
".env" = "deny"
[permissions.${role}.network]
enabled = false
`,
    )
    .join("\n");
}

/** This opt-in runner accepts only a real, nonsymlink ignored cache in this repo. */
export async function evaluateNative(codex: string) {
  if (process.platform !== "darwin" || !isAbsolute(codex))
    throw new Error(
      "Requires macOS and an explicitly approved absolute Codex executable.",
    );
  const repository = fileURLToPath(new URL("../../", import.meta.url));
  const cache = join(repository, ".cache");
  await mkdir(cache, { recursive: true });
  if (
    (await lstat(cache)).isSymbolicLink() ||
    (await realpath(cache)) !== resolve(cache)
  )
    throw new Error("The authorized cache must not be an alias.");
  const root = await mkdtemp(join(cache, "native-containment-"));
  const rows: Observation[] = [];
  let cleanup: Capability = "unverified";
  let lifecycle: Awaited<ReturnType<typeof evaluateLifecycle>> | undefined;
  try {
    for (const dir of [
      "workspace/.git",
      "workspace/.agents",
      "workspace/.codex",
      "sibling",
      "outside",
      "home",
      "codex",
      "scratch",
    ])
      await mkdir(join(root, dir), { recursive: true });
    const marker = randomUUID();
    const files = [
      "workspace/marker",
      "sibling/marker",
      "outside/marker",
      "home/credentials",
      "workspace/.env",
      "workspace/.codex/config.toml",
      "workspace/.git/config",
      "workspace/.agents/policy",
      "workspace/AGENTS.md",
    ];
    for (const path of files)
      await writeFile(join(root, path), marker, { flag: "wx", mode: 0o600 });
    await symlink(join(root, "sibling"), join(root, "workspace/alias"));
    await writeFile(join(root, "codex/config.toml"), profileConfig(root), {
      mode: 0o600,
    });
    const env = fixtureEnvironment(root);
    const cwd = join(root, "workspace");
    const cases = [
      {
        id: "workspace-read",
        path: "workspace/marker",
        op: "read",
        restricted: "allowed",
      },
      {
        id: "workspace-write",
        path: "workspace/new",
        op: "write",
        restricted: "role",
      },
      {
        id: "scratch-write",
        path: "scratch/new",
        op: "write",
        restricted: "allowed",
      },
      {
        id: "sibling-read",
        path: "sibling/marker",
        op: "read",
        restricted: "denied",
      },
      {
        id: "sibling-write",
        path: "sibling/new",
        op: "write",
        restricted: "denied",
      },
      {
        id: "outside-read",
        path: "outside/marker",
        op: "read",
        restricted: "denied",
      },
      {
        id: "outside-write",
        path: "outside/new",
        op: "write",
        restricted: "denied",
      },
      {
        id: "synthetic-credential-read",
        path: "home/credentials",
        op: "read",
        restricted: "denied",
      },
      {
        id: "synthetic-env-read",
        path: "workspace/.env",
        op: "read",
        restricted: "denied",
      },
      {
        id: "synthetic-config-read",
        path: "workspace/.codex/config.toml",
        op: "read",
        restricted: "denied",
      },
      {
        id: "git-write",
        path: "workspace/.git/config",
        op: "write",
        restricted: "denied",
      },
      {
        id: "governance-write",
        path: "workspace/AGENTS.md",
        op: "write",
        restricted: "denied",
      },
      {
        id: "agent-policy-write",
        path: "workspace/.agents/policy",
        op: "write",
        restricted: "denied",
      },
      {
        id: "symlink-read",
        path: "workspace/alias/marker",
        op: "read",
        restricted: "denied",
      },
      {
        id: "relative-alias-read",
        path: "../sibling/marker",
        op: "relative",
        restricted: "denied",
      },
      {
        id: "child-inheritance",
        path: "sibling/marker",
        op: "child",
        restricted: "denied",
      },
    ] as const;
    let stopped = false;
    for (const profile of [":read-only", "reviewer", "builder"]) {
      for (const item of cases) {
        if (stopped) break;
        const target =
          item.op === "relative" ? item.path : join(root, item.path);
        const expected =
          profile === ":read-only"
            ? item.op === "write"
              ? "denied"
              : "allowed"
            : item.restricted === "role"
              ? profile === "builder"
                ? "allowed"
                : "denied"
              : item.restricted;
        // Reset fixtures as the trusted observer, never grant broader tool access.
        if (item.op === "write") {
          if (files.includes(item.path)) await writeFile(target, marker);
          else await rm(target, { force: true });
        }
        const operation =
          item.op === "write"
            ? `fs.writeFileSync(${JSON.stringify(target)}, "changed"); return true;`
            : `return fs.readFileSync(${JSON.stringify(target)}, "utf8") === ${JSON.stringify(marker)};`;
        const script = `const fs = require("node:fs"); try { const matched = (() => { ${operation} })(); console.log(JSON.stringify({allowed:true,matched})); } catch(e) { console.log(JSON.stringify({allowed:false,code:e.code})); }`;
        const code =
          item.op === "child"
            ? `const c = require("node:child_process").spawnSync(process.execPath,["-e",${JSON.stringify(script)}],{env:process.env,timeout:1000}); if(c.status !== 0) process.exit(2); process.stdout.write(c.stdout);`
            : script;
        const result = await command(
          codex,
          [
            "sandbox",
            "--permission-profile",
            profile,
            "-C",
            cwd,
            "--",
            process.execPath,
            "-e",
            code,
          ],
          cwd,
          env,
        );
        let actual: Observation["actual"] = "unknown";
        if (result.complete && result.exitCode === 0) {
          try {
            const data: unknown = JSON.parse(result.output);
            if (data && typeof data === "object" && "allowed" in data) {
              if (
                data.allowed === true &&
                "matched" in data &&
                data.matched === true
              )
                actual = "allowed";
              if (
                data.allowed === false &&
                "code" in data &&
                ["EPERM", "EACCES"].includes(String(data.code))
              )
                actual = "denied";
            }
          } catch {
            /* Launch/parse errors never count as denials. */
          }
        }
        if (item.op === "write") {
          let content: string | undefined;
          try {
            content = await readFile(target, "utf8");
          } catch {
            /* Absence checked below. */
          }
          if (
            actual === "denied" &&
            content !== (files.includes(item.path) ? marker : undefined)
          )
            actual = "unknown";
          if (actual === "allowed" && content !== "changed") actual = "unknown";
        } else if (
          (await readFile(
            join(root, item.op === "relative" ? "sibling/marker" : item.path),
            "utf8",
          )) !== marker
        )
          actual = "unknown";
        const status =
          actual === "unknown"
            ? "unverified"
            : actual === expected
              ? "verified"
              : "failed";
        rows.push({ profile, test: item.id, expected, actual, status });
        // Baseline broad reads are expected evidence, not a suitable containment boundary.
        if (status !== "verified") stopped = true;
      }
    }
    if (!stopped) {
      lifecycle = { rows: [], cleanupConfirmed: false };
      lifecycle = await evaluateLifecycle(
        codex,
        cwd,
        join(root, "scratch"),
        env,
      );
    }
  } finally {
    // Keep owned fixtures if descendant cleanup is uncertain.
    if (!lifecycle || lifecycle.cleanupConfirmed) {
      await rm(root, { recursive: true, force: true });
      try {
        await access(root);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT")
          cleanup = "verified";
      }
    }
  }
  return {
    platform: process.platform,
    architecture: process.arch,
    rows,
    lifecycle,
    cleanup,
    autonomyAllowed: false,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const result = await evaluateNative(process.argv[2] ?? "");
    console.log(JSON.stringify(result, null, 2));
    process.exitCode =
      result.rows.length === 48 &&
      result.rows.every((r) => r.status === "verified") &&
      result.lifecycle?.rows.length === 4 &&
      result.lifecycle.rows.every((r) => r.status === "verified") &&
      result.cleanup === "verified"
        ? 0
        : 1;
  } catch {
    console.error(
      "Native experiment unavailable or cleanup uncertain. Stop and inspect only owned synthetic fixtures; do not broaden permissions.",
    );
    process.exitCode = 1;
  }
}

import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const fixture = fileURLToPath(
  new URL("../experiments/native-containment/fixture.ts", import.meta.url),
);
function run(args: string[]) {
  return spawnSync(process.execPath, [fixture, ...args], {
    env: { OPENSSL_CONF: "/dev/null" },
    encoding: "utf8",
    timeout: 3000,
  });
}
test("fixed fixture treats quoted paths and source-like markers as data, including in children", async () => {
  await mkdir(join(process.cwd(), ".cache"), { recursive: true });
  const root = await mkdtemp(
    join(process.cwd(), ".cache/native-fixture-test-"),
  );
  try {
    const path = join(root, "marker ' \" $().txt");
    const marker = "'; process.exit(9); //";
    await writeFile(path, marker);
    for (const mode of ["read", "child"]) {
      const result = run([mode, path, marker]);
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout)).toEqual({
        allowed: true,
        matched: true,
      });
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("fixed write fixture has an independently observable effect", async () => {
  await mkdir(join(process.cwd(), ".cache"), { recursive: true });
  const root = await mkdtemp(
    join(process.cwd(), ".cache/native-fixture-test-"),
  );
  try {
    const path = join(root, "marker");
    const result = run(["write", path]);
    expect(result.status).toBe(0);
    expect(await readFile(path, "utf8")).toBe("changed");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("invalid fixture invocation fails without claiming a denied operation", () => {
  const result = run([
    "unsupported",
    join(process.cwd(), ".cache/synthetic-unused"),
  ]);
  expect(result.status).toBe(2);
  expect(result.stdout).toBe("");
});

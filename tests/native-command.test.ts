import { expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { command } from "../experiments/native-containment/command.ts";

const env = { OPENSSL_CONF: "/dev/null", ONLY_SYNTHETIC: "yes" };
test("probe uses the explicit environment and reports observable exit", async () => {
  const result = await command(
    process.execPath,
    [
      "-e",
      'console.log(process.env.ONLY_SYNTHETIC === "yes" && process.env.HOME === undefined);',
    ],
    process.cwd(),
    env,
  );
  expect(result).toEqual({ exitCode: 0, complete: true, output: "true\n" });
});
test("nonzero exit and incomplete launch are not a positive control", async () => {
  const nonzero = await command(
    process.execPath,
    ["-e", "process.exit(7)"],
    process.cwd(),
    env,
  );
  expect(nonzero.exitCode).toBe(7);
  const missing = await command(
    join(process.cwd(), ".cache", `missing-executable-${randomUUID()}`),
    [],
    process.cwd(),
    env,
  );
  expect(missing.complete).toBe(false);
});
test("oversized output cannot become complete passing evidence", async () => {
  const result = await command(
    process.execPath,
    ["-e", 'process.stdout.write("x".repeat(17000));'],
    process.cwd(),
    env,
  );
  expect(result.complete).toBe(false);
  expect(Buffer.byteLength(result.output)).toBeLessThanOrEqual(16384);
});
test("deadline expiration is incomplete evidence", async () => {
  const result = await command(
    process.execPath,
    ["-e", "setInterval(()=>{},1000)"],
    process.cwd(),
    env,
    undefined,
    100,
  );
  expect(result.complete).toBe(false);
});
test("cancellation before launch produces no positive-control output", async () => {
  const controller = new AbortController();
  controller.abort();
  const result = await command(
    process.execPath,
    ["-e", 'console.log("unexpected")'],
    process.cwd(),
    env,
    controller.signal,
  );
  expect(result).toEqual({ exitCode: null, complete: false, output: "" });
});

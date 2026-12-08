import { expect, test, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { writeMatches } from "../experiments/native-containment/probe.ts";

vi.mock("node:fs/promises", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:fs/promises")>()),
  readFile: vi.fn(),
}));

test("observer verifies actual content and detects unexpected mutation", async () => {
  vi.mocked(readFile).mockResolvedValue("synthetic-marker");
  expect(await writeMatches("/fixture", "synthetic-marker")).toBe(true);
  expect(await writeMatches("/fixture", "changed")).toBe(false);
  expect(await writeMatches("/fixture", undefined)).toBe(false);
});
test("only ENOENT establishes absence, and cannot establish an intact existing marker", async () => {
  vi.mocked(readFile).mockRejectedValue(
    Object.assign(new Error(), { code: "ENOENT" }),
  );
  expect(await writeMatches("/fixture", undefined)).toBe(true);
  expect(await writeMatches("/fixture", "synthetic-marker")).toBe(false);
});
test.each(["EACCES", "EPERM", "EIO"])(
  "observer %s cannot prove absence or intact content",
  async (code) => {
    vi.mocked(readFile).mockRejectedValue(
      Object.assign(new Error("synthetic-private-diagnostic"), { code }),
    );
    expect(await writeMatches("/fixture", undefined)).toBe(false);
    expect(await writeMatches("/fixture", "synthetic-marker")).toBe(false);
  },
);

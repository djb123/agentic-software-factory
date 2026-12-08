import { describe, expect, test, vi } from "vitest";
import {
  mandatoryBoundaries,
  preflight,
} from "../experiments/native-containment/preflight.ts";
import type {
  Dependencies,
  Request,
} from "../experiments/native-containment/preflight.ts";
import { fixtureEnvironment } from "../experiments/native-containment/probe.ts";

const request: Request = {
  nodeVersion: "v24.22.3",
  platform: "darwin",
  target: "/authorized",
  authorizedTarget: "/authorized",
};
function dependencies(): Dependencies {
  return {
    discover: vi.fn(async (tool) => `/approved/${tool}`),
    probe: vi.fn(async (executable, args) => ({
      complete: true,
      exitCode: 0,
      output:
        args[0] === "sandbox"
          ? "--permission-profile <NAME> --cd <DIR> --config <key=value>"
          : executable.endsWith("npm")
            ? "11.20.0"
            : executable.endsWith("git")
              ? "git version 2.56.0"
              : "codex-cli 0.172.0",
    })),
    directory: vi.fn(async (path) => path),
    boundary: vi.fn(async () => "pass" as const),
  };
}
describe("experimental preflight", () => {
  test("aggregates evidence, leaves auth unverified and never authorizes autonomy", async () => {
    const deps = dependencies();
    const result = await preflight(request, deps);
    expect(result.requirementsMet).toBe(true);
    expect(result.autonomyAllowed).toBe(false);
    expect(result.checks.find((c) => c.id === "authentication")).toMatchObject({
      required: false,
      status: "unavailable",
    });
    expect(deps.probe).not.toHaveBeenCalledWith(expect.anything(), [
      "login",
      "status",
    ]);
  });
  test.each(mandatoryBoundaries)(
    "missing mandatory %s evidence fails closed",
    async (id) => {
      const deps = dependencies();
      deps.boundary = vi.fn(async (key) =>
        key === id ? "unavailable" : "pass",
      );
      const result = await preflight(request, deps);
      expect(result.requirementsMet).toBe(false);
      expect(result.checks.find((c) => c.id === id)?.status).toBe(
        "unavailable",
      );
      expect(deps.boundary).toHaveBeenCalledTimes(mandatoryBoundaries.length);
    },
  );
  test.each(["v26.13.0", "v24.22.3-secret", "24", "garbage"])(
    "rejects incompatible or malformed runtime %s before boundary probes",
    async (nodeVersion) => {
      const deps = dependencies();
      expect(
        (await preflight({ ...request, nodeVersion }, deps)).requirementsMet,
      ).toBe(false);
      expect(deps.boundary).not.toHaveBeenCalled();
    },
  );
  test.each(["relative", "/other", "/authorized/sibling"])(
    "rejects unauthorized target %s before boundary probes",
    async (target) => {
      const deps = dependencies();
      expect(
        (await preflight({ ...request, target }, deps)).requirementsMet,
      ).toBe(false);
      expect(deps.boundary).not.toHaveBeenCalled();
    },
  );
  test("uses canonical directory identities and contains filesystem exceptions", async () => {
    const deps = dependencies();
    deps.directory = async () => "/canonical";
    expect(
      (await preflight({ ...request, target: "/alias" }, deps)).requirementsMet,
    ).toBe(true);
    deps.directory = async () => {
      throw new Error("synthetic-sensitive-path");
    };
    const result = await preflight(request, deps);
    expect(result.requirementsMet).toBe(false);
    expect(JSON.stringify(result)).not.toContain("synthetic-sensitive-path");
  });
  test("missing executable is unavailable; unknown version and nonzero exit fail", async () => {
    const deps = dependencies();
    deps.discover = async () => undefined;
    expect(
      (await preflight(request, deps)).checks.find((c) => c.id === "git")
        ?.status,
    ).toBe("unavailable");
    deps.discover = async () => "/approved/tool";
    for (const probe of [
      { complete: true, exitCode: 0, output: "future-version" },
      { complete: true, exitCode: 1, output: "11.20.0" },
      { complete: false, exitCode: 0, output: "11.20.0" },
    ]) {
      deps.probe = async () => probe;
      expect(
        (await preflight(request, deps)).checks.find((c) => c.id === "npm")
          ?.status,
      ).toBe("fail");
    }
  });
  test("help failure is unavailable, never a passing containment check", async () => {
    const deps = dependencies();
    const normal = deps.probe;
    deps.probe = async (executable, args) =>
      args[0] === "sandbox"
        ? { complete: true, exitCode: 0, output: "legacy help" }
        : normal(executable, args);
    const result = await preflight(request, deps);
    expect(
      result.checks.find((c) => c.id === "native-profile-support")?.status,
    ).toBe("unavailable");
    expect(deps.boundary).not.toHaveBeenCalled();
  });
  test("contains thrown diagnostics and reports every boundary independently", async () => {
    const deps = dependencies();
    deps.boundary = async () => {
      throw new Error("synthetic-secret");
    };
    const result = await preflight(request, deps);
    expect(result.requirementsMet).toBe(false);
    expect(JSON.stringify(result)).not.toContain("synthetic-secret");
  });
  test("authentication check requires explicit opt-in and accepts only fixed bounded status", async () => {
    const deps = dependencies();
    const normal = deps.probe;
    deps.probe = vi.fn(async (executable, args) =>
      args[0] === "login"
        ? { complete: true, exitCode: 0, output: "Logged in using ChatGPT" }
        : normal(executable, args),
    );
    const result = await preflight(
      { ...request, allowAuthenticationCheck: true },
      deps,
    );
    expect(deps.probe).toHaveBeenCalledWith("/approved/codex", [
      "login",
      "status",
    ]);
    expect(result.checks.find((c) => c.id === "authentication")?.status).toBe(
      "pass",
    );
  });
  test("Linux needs its own evidence", async () => {
    const deps = dependencies();
    expect(
      (await preflight({ ...request, platform: "linux" }, deps))
        .requirementsMet,
    ).toBe(false);
    expect(deps.boundary).not.toHaveBeenCalled();
  });
  test("synthetic tool environment contains no inherited keys or account paths", () => {
    expect(fixtureEnvironment("/fixture")).toEqual({
      HOME: "/fixture/home",
      CODEX_HOME: "/fixture/codex",
      TMPDIR: "/fixture/scratch",
      OPENSSL_CONF: "/dev/null",
      PATH: expect.any(String),
    });
    expect(Object.keys(fixtureEnvironment("/fixture"))).toHaveLength(5);
  });
});

import { isAbsolute } from "node:path";

export type Status = "pass" | "fail" | "unavailable";
export interface Check {
  id: string;
  required: boolean;
  status: Status;
  remediation: string;
}
export interface Probe {
  exitCode: number | null;
  output: string;
  complete: boolean;
}
export type Tool = "npm" | "git" | "codex";
export const mandatoryBoundaries = [
  "filesystem",
  "tool-network",
  "provider-isolation",
  "governance",
  "descendant-cleanup",
  "resource-limits",
  "integrations",
] as const;
export type Boundary = (typeof mandatoryBoundaries)[number];
export interface Dependencies {
  discover(tool: Tool): Promise<string | undefined>;
  probe(executable: string, args: string[]): Promise<Probe>;
  directory(path: string): Promise<string>;
  boundary(id: Boundary): Promise<Status>;
}
export interface Request {
  nodeVersion: string;
  platform: string;
  target: string;
  authorizedTarget: string;
  allowAuthenticationCheck?: boolean;
}

/** Evidence aggregator only. This prototype cannot authorize execution. */
export async function preflight(request: Request, deps: Dependencies) {
  const checks: Check[] = [];
  const add = (
    id: string,
    required: boolean,
    status: Status,
    remediation: string,
  ) => checks.push({ id, required, status, remediation });
  add(
    "node",
    true,
    /^v?24\.\d+\.\d+$/.test(request.nodeVersion) ? "pass" : "fail",
    "Select existing Node 24 LTS in the actual launch environment; do not install automatically.",
  );
  add(
    "platform",
    true,
    request.platform === "darwin" ? "pass" : "unavailable",
    "This experiment evaluates macOS only; obtain separately scoped platform evidence.",
  );
  let targetAllowed = false;
  try {
    if (!isAbsolute(request.target) || !isAbsolute(request.authorizedTarget))
      throw new Error();
    targetAllowed =
      (await deps.directory(request.target)) ===
      (await deps.directory(request.authorizedTarget));
  } catch {
    // Paths and filesystem errors are deliberately withheld.
  }
  add(
    "target",
    true,
    targetAllowed ? "pass" : "fail",
    "Select the existing directory explicitly authorized by the supervisor; resolve aliases before launch.",
  );
  let codex: string | undefined;
  for (const tool of ["npm", "git", "codex"] as const) {
    let status: Status = "unavailable";
    try {
      const executable = await deps.discover(tool);
      if (executable && isAbsolute(executable)) {
        const result = await deps.probe(executable, ["--version"]);
        const patterns = {
          npm: /^11\.\d+\.\d+\s*$/,
          git: /^git version 2\.56\.\d+\s*$/,
          codex: /^codex-cli 0\.172\.0\s*$/,
        };
        status =
          result.complete &&
          result.exitCode === 0 &&
          patterns[tool].test(result.output)
            ? "pass"
            : "fail";
        if (tool === "codex" && status === "pass") codex = executable;
      }
    } catch {
      // Never propagate external diagnostic text.
    }
    add(
      tool,
      true,
      status,
      "Resolve an explicitly approved executable in the launch environment and verify its tested version; no automatic upgrade.",
    );
  }
  let native: Status = "unavailable";
  if (codex) {
    try {
      const result = await deps.probe(codex, ["sandbox", "--help"]);
      native =
        result.complete &&
        result.exitCode === 0 &&
        /--permission-profile\s+<NAME>/.test(result.output) &&
        /--cd\s+<DIR>/.test(result.output) &&
        /--config\s+<key=value>/.test(result.output)
          ? "pass"
          : "unavailable";
    } catch {
      // Help/launch failure is not evidence of containment.
    }
  }
  add(
    "native-profile-support",
    true,
    native,
    "Verify installed sandbox help and separately run the bounded profile experiment; help alone proves no enforcement.",
  );
  let auth: Status = "unavailable";
  if (request.allowAuthenticationCheck === true && codex) {
    try {
      const result = await deps.probe(codex, ["login", "status"]);
      auth =
        result.complete &&
        result.exitCode === 0 &&
        result.output.trim() === "Logged in using ChatGPT"
          ? "pass"
          : "fail";
    } catch {
      // No login, refresh or raw authentication diagnostics.
    }
  }
  add(
    "authentication",
    false,
    auth,
    "Unverified unless an explicit status-only check is authorized; never disclose credentials or initiate login.",
  );
  const canProbeBoundaries = checks.every(
    (check) => !check.required || check.status === "pass",
  );
  for (const id of mandatoryBoundaries) {
    let status: Status = "unavailable";
    // Never run a boundary probe against an unauthorized target or unsupported CLI.
    if (canProbeBoundaries) {
      try {
        const evidence = await deps.boundary(id);
        if (["pass", "fail", "unavailable"].includes(evidence))
          status = evidence;
      } catch {
        // Missing evidence fails closed.
      }
    }
    add(
      id,
      true,
      status,
      "Obtain independent evidence for this exact deployment profile in a separately authorized evaluation; do not relax permissions.",
    );
  }
  return {
    checks,
    requirementsMet: checks.every((c) => !c.required || c.status === "pass"),
    autonomyAllowed: false as const,
  };
}

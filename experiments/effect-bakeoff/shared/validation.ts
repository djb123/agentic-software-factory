import type {
  AgentResponse,
  AgentRole,
  ApprovedIssue,
  Result,
  ValidationService,
} from "./contracts.js";

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const text = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= 1_024;
function dense(value: unknown[]): boolean {
  for (let index = 0; index < value.length; index++)
    if (!Object.hasOwn(value, index)) return false;
  return true;
}
const texts = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.length <= 20 &&
  dense(value) &&
  value.every(text);
const keys = (value: Record<string, unknown>, expected: string[]): boolean =>
  Object.keys(value).length === expected.length &&
  expected.every((key) => Object.hasOwn(value, key));

function invalid<T>(
  stage: AgentRole,
  code: "invalid_input" | "invalid_response",
): Result<T> {
  return {
    ok: false,
    failure: {
      code,
      stage,
      retryable: false,
      message: `Provide a bounded synthetic ${code === "invalid_input" ? "approved issue" : `${stage} response`} matching the shared contract.`,
    },
  };
}
function issue(value: unknown): Result<ApprovedIssue> {
  if (
    !object(value) ||
    !keys(value, ["kind", "id", "title", "acceptanceCriteria"]) ||
    value.kind !== "approved-synthetic-issue" ||
    !text(value.id) ||
    !text(value.title) ||
    !texts(value.acceptanceCriteria)
  )
    return invalid("specification", "invalid_input");
  return { ok: true, value: value as unknown as ApprovedIssue };
}
function response(role: AgentRole, value: unknown): Result<AgentResponse> {
  if (!object(value) || value.role !== role || !text(value.summary))
    return invalid(role, "invalid_response");
  let valid: boolean;
  if (role === "specification") {
    valid =
      keys(value, ["role", "summary", "acceptanceCriteria"]) &&
      texts(value.acceptanceCriteria);
  } else if (role === "builder") {
    valid =
      keys(value, ["role", "summary", "artifact"]) &&
      value.artifact === "synthetic-patch";
  } else {
    valid =
      keys(value, ["role", "summary", "findings"]) &&
      Array.isArray(value.findings) &&
      value.findings.length <= 20 &&
      dense(value.findings) &&
      value.findings.every(
        (finding: unknown) =>
          object(finding) &&
          keys(finding, ["severity", "message"]) &&
          text(finding.message) &&
          typeof finding.severity === "string" &&
          ["blocker", "major", "minor", "info"].includes(finding.severity),
      );
  }
  return valid
    ? { ok: true, value: value as unknown as AgentResponse }
    : invalid(role, "invalid_response");
}
export const validation: ValidationService = { issue, response };

import { isDeepStrictEqual } from "node:util";
import type { ExecutionResult } from "./types.js";

/** Schema validity does not establish that the task returned the known fixture. */
export function verifyDemoResult(
  result: ExecutionResult,
  expected: unknown,
): ExecutionResult {
  if (result.status !== "success") return result;
  const { response, ...metrics } = result;
  if (isDeepStrictEqual(response, expected)) return result;
  return {
    ...metrics,
    status: "invalid_response",
    failure: {
      code: "fixture_mismatch",
      message: "Codex response does not match the expected synthetic fixture.",
    },
  };
}

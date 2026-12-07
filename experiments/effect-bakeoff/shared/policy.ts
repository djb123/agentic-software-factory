/** Frozen experimental defaults; see policy.md for semantics and rationale. */
export const policy = Object.freeze({
  reviewConcurrency: 2,
  maxAttempts: 3,
  maxRevisions: 2,
  agentTimeoutMs: 100,
  acquisitionTimeoutMs: 50,
  gateTimeoutMs: 50,
  workflowTimeoutMs: 1_000,
  cleanupTimeoutMs: 50,
  retryDelaysMs: Object.freeze([10, 20] as const),
});

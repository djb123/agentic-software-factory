export const factoryName = "Agentic Software Factory";

export type * from "./domain/contracts.js";
export { isAttemptOutcome, isTokenUsage } from "./domain/outcome.js";
export { validateSyntheticPlan } from "./domain/validate-plan.js";
export type { SyntheticPlanValidation } from "./domain/validate-plan.js";
export { planAuto } from "./domain/auto-planner.js";
export type {
  AutoPlanResult,
  AutoTeamRationale,
} from "./domain/auto-planner.js";
export { autoSignalIds } from "./domain/auto-planner-input.js";
export type {
  AutoAssessment,
  AutoPlanRequest,
  AutoRoute,
  AutoSignal,
  AutoSignalId,
} from "./domain/auto-planner-input.js";
export { runSyntheticStory } from "./execution/synthetic-runner.js";
export type {
  SyntheticClock,
  SyntheticRunRequest,
  SyntheticRunResult,
  SyntheticWorker,
} from "./execution/synthetic-runner.js";
export { syntheticTransientFailureCode } from "./execution/attempt-result.js";
export type {
  SyntheticGate,
  SyntheticQualityPolicy,
} from "./execution/quality-gate.js";

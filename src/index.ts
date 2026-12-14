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
export { loadFoundationalSkillCatalog } from "./skills/foundational-catalog.js";
export type { FoundationalCatalogResult } from "./skills/foundational-catalog.js";
export { foundationalSkillBudgetCeiling } from "./skills/select-assignment-skills.js";
export type {
  SkillInstructionBudget,
  SkillSelection,
} from "./skills/select-assignment-skills.js";
export { openDiscoverySession } from "./discovery/session.js";
export { discoveryLimitCeilings } from "./discovery/contracts.js";
export type * from "./discovery/contracts.js";
export { openSyntheticPublication } from "./discovery/publication.js";
export type { SyntheticReviewPreview } from "./discovery/publication.js";
export { createSyntheticIssueFixture } from "./discovery/synthetic-issue.js";
export type {
  SyntheticIssue,
  SyntheticIssueAdapter,
  SyntheticIssueContent,
  SyntheticIssueWrite,
  SyntheticReviewBasis,
} from "./discovery/synthetic-issue.js";

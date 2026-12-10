export const factoryName = "Agentic Software Factory";

export type * from "./domain/contracts.js";
export { isAttemptOutcome, isTokenUsage } from "./domain/outcome.js";
export { validateSyntheticPlan } from "./domain/validate-plan.js";
export type { SyntheticPlanValidation } from "./domain/validate-plan.js";

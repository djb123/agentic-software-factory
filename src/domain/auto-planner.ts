import {
  autoSignalIds,
  isAutoAssessment,
  isAutoAuthorization,
  isAutoPlanRequest,
  isAutoRouting,
  maxAutoEntries,
  permissionKey,
} from "./auto-planner-input.js";
import type {
  AutoRoute,
  AutoSignal,
  AutoSignalId,
} from "./auto-planner-input.js";
import { hasReference, isId, isIdList, uniqueBy } from "./boundary.js";
import type {
  Assignment,
  ExecutionPlan,
  PlanAuthorization,
  PlanLimits,
  ResponsibilityDefinition,
  SyntheticPlanPolicy,
  VersionedReference,
  WorkItemSnapshot,
} from "./contracts.js";
import {
  conflicts,
  hasPermissionGrant,
  limitFields,
  matchesApproval,
  validateSyntheticPlan,
} from "./validate-plan.js";
import type { SyntheticPlanValidation } from "./validate-plan.js";

type Effort = Assignment["effort"];
type Placement =
  SyntheticPlanPolicy["requiredResponsibilities"][number]["placement"];
type Kind = ResponsibilityDefinition["kind"];
type Phase = "design" | "delivery" | "verification";

interface Rule {
  readonly id: string;
  readonly signal?: AutoSignalId;
  readonly effort: Effort;
  readonly coverage: readonly (readonly [
    id: string,
    kind: Kind,
    placement?: Placement,
  ])[];
}

const rules: readonly Rule[] = [
  {
    id: "lean-core",
    effort: "low",
    coverage: [
      ["implement", "implementation", "composable"],
      ["qa", "independent-verification", "composable"],
      ["code-review", "independent-verification", "composable"],
    ],
  },
  {
    id: "design-first",
    signal: "complex-change",
    effort: "medium",
    coverage: [["technical-design", "support", "composable"]],
  },
  {
    id: "customer-experience",
    signal: "customer-facing",
    effort: "medium",
    coverage: [
      ["ui-review", "independent-verification", "composable"],
      ["ux-review", "independent-verification", "composable"],
    ],
  },
  {
    id: "security-impact",
    signal: "security-privacy-auth",
    effort: "high",
    coverage: [["security-review", "independent-verification", "standalone"]],
  },
  {
    id: "data-impact",
    signal: "data-migration",
    effort: "high",
    coverage: [["data-review", "independent-verification", "standalone"]],
  },
  {
    id: "platform-impact",
    signal: "platform-infrastructure",
    effort: "high",
    coverage: [["platform-review", "independent-verification", "standalone"]],
  },
  {
    id: "critical-impact",
    signal: "critical-impact",
    effort: "high",
    coverage: [["security-review", "independent-verification", "standalone"]],
  },
  {
    id: "documentation-impact",
    signal: "documentation-change",
    effort: "low",
    coverage: [["document", "support"]],
  },
];

type EffectiveRequirements = Pick<
  SyntheticPlanPolicy,
  "requiredResponsibilities" | "incompatibleResponsibilities"
>;

interface CoverageDecision {
  readonly responsibilityId: string;
  readonly ruleIds: readonly string[];
  readonly signalIds: readonly AutoSignalId[];
  readonly reason:
    | "required-by-policy"
    | "required-by-rule"
    | "relevant-optional"
    | "signal-absent"
    | "optional-signal-unresolved"
    | "optional-route-unavailable";
  readonly mandatory: boolean;
  readonly included: boolean;
  readonly skills: readonly VersionedReference[];
}

type SplitReason =
  | "standalone-required"
  | "incompatible-responsibilities"
  | "incompatible-permissions"
  | "grants-do-not-intersect"
  | "reference-version-conflict";

interface AssignmentDecision {
  readonly assignmentId: string;
  readonly phase: Phase;
  readonly reason: "first-in-phase" | "composed" | "separated";
  readonly splitReasons: readonly SplitReason[];
}

export interface AutoTeamRationale {
  readonly signals: readonly (AutoSignal & { readonly id: AutoSignalId })[];
  readonly coverage: readonly CoverageDecision[];
  readonly grouping: readonly AssignmentDecision[];
  readonly effort: {
    readonly intent: Effort;
    readonly ruleIds: readonly string[];
  };
  readonly limits: {
    readonly requested: ExecutionPlan["requestedLimits"];
    readonly effective: PlanLimits;
    readonly cappedByAuthorization: readonly (keyof PlanLimits)[];
  };
}

export type AutoPlanResult =
  | {
      readonly status: "ready";
      readonly plan: ExecutionPlan;
      /** Trusted caller output, not part of the plan and not an authorization. */
      readonly effectiveRequirements: EffectiveRequirements;
      readonly rationale: AutoTeamRationale;
    }
  | ({
      readonly status: "blocked";
    } & (
      | { readonly code: "invalid-request"; readonly next: "correct-request" }
      | {
          readonly code:
            "missing-approval" | "invalid-approval" | "approval-mismatch";
          readonly next: "obtain-exact-approval";
        }
      | {
          readonly code: "invalid-assessment" | "assessment-mismatch";
          readonly next: "clarify-assessment";
        }
      | {
          readonly code: "unresolved-signal" | "insufficient-requirements";
          readonly next: "clarify-assessment";
          readonly signalId: AutoSignalId;
          readonly state: AutoSignal["state"];
        }
      | {
          readonly code: "invalid-routing";
          readonly next: "correct-trusted-routing";
        }
      | {
          readonly code: "unavailable-coverage" | "invalid-coverage";
          readonly next: "correct-trusted-routing";
          readonly responsibilityId: string;
        }
      | {
          readonly code: "invalid-generated-plan";
          readonly next: "resolve-validation-failure";
          readonly validation: Extract<
            SyntheticPlanValidation,
            { valid: false }
          >;
          readonly responsibilityIds: readonly string[];
        }
    ));

type Blocked = Extract<AutoPlanResult, { status: "blocked" }>;

function blocked<Code extends Blocked["code"], Next extends Blocked["next"]>(
  code: Code,
  next: Next,
) {
  return { status: "blocked", code, next } as const;
}

function sorted<T>(values: readonly T[], key: (value: T) => string): T[] {
  return values.toSorted((a, b) => {
    const first = key(a);
    const second = key(b);
    if (first === second) return 0;
    return first < second ? -1 : 1;
  });
}

function union<T>(values: readonly T[], key: (value: T) => string): T[] {
  return sorted(
    [...new Map(values.map((value) => [key(value), value])).values()],
    key,
  );
}

function reference({ id, version }: VersionedReference): VersionedReference {
  return { id, version };
}

function referenceKey({ id, version }: VersionedReference): string {
  return JSON.stringify([id, version]);
}

function requirementsFor(
  policy: SyntheticPlanPolicy,
  activeRules: ReadonlySet<Rule>,
): EffectiveRequirements {
  const required = new Map<string, Placement>();
  for (const { id, placement } of policy.requiredResponsibilities) {
    required.set(id, placement);
  }
  for (const { coverage } of activeRules) {
    for (const [id, , placement] of coverage) {
      if (placement && required.get(id) !== "standalone")
        required.set(id, placement);
    }
  }
  const pairs: (readonly [string, string])[] =
    policy.incompatibleResponsibilities.map(([a, b]) =>
      a <= b ? [a, b] : [b, a],
    );
  if (required.has("ui-review") && required.has("ux-review")) {
    pairs.push(["ui-review", "ux-review"]);
  }
  return {
    requiredResponsibilities: sorted([...required], ([id]) => id).map(
      ([id, placement]) => ({
        id,
        placement,
      }),
    ),
    incompatibleResponsibilities: union(pairs, (pair) => JSON.stringify(pair)),
  };
}

interface Selected {
  readonly route: AutoRoute;
  readonly definition: ResponsibilityDefinition;
  readonly phase: Phase;
  readonly standalone: boolean;
}

function selectCoverage(
  routing: readonly AutoRoute[],
  policy: SyntheticPlanPolicy,
  requirements: EffectiveRequirements,
  activeRules: ReadonlySet<Rule>,
  signals: Record<AutoSignalId, AutoSignal>,
): { selected: Selected[]; decisions: CoverageDecision[] } | Blocked {
  const required = new Map(
    requirements.requiredResponsibilities.map(({ id, placement }) => [
      id,
      placement,
    ]),
  );
  const baseline = new Set(policy.requiredResponsibilities.map(({ id }) => id));
  const candidates = new Set([
    ...required.keys(),
    ...rules.flatMap(({ coverage }) => coverage.map(([id]) => id)),
  ]);
  const selected: Selected[] = [];
  const decisions: CoverageDecision[] = [];
  for (const id of [...candidates].sort()) {
    const evaluated = rules.filter(({ coverage }) =>
      coverage.some(([candidate]) => candidate === id),
    );
    const active = evaluated.filter((rule) => activeRules.has(rule));
    const mandatory = required.has(id);
    const route = routing.find(
      ({ responsibilityId }) => responsibilityId === id,
    );
    const included = mandatory || (active.length > 0 && route !== undefined);
    let reason: CoverageDecision["reason"] = "signal-absent";
    if (included) {
      reason = "relevant-optional";
      if (mandatory)
        reason = baseline.has(id) ? "required-by-policy" : "required-by-rule";
    } else if (active.length > 0) {
      reason = "optional-route-unavailable";
    } else if (
      evaluated.some(
        ({ signal }) => signal && signals[signal].state !== "absent",
      )
    ) {
      reason = "optional-signal-unresolved";
    }
    const contributingRules = included ? active : evaluated;
    decisions.push({
      responsibilityId: id,
      ruleIds: contributingRules.map(({ id }) => id),
      signalIds: contributingRules.flatMap(({ signal }) =>
        signal ? [signal] : [],
      ),
      reason,
      mandatory,
      included,
      skills:
        included && route
          ? sorted(route.skills, referenceKey).map(reference)
          : [],
    });

    if (!included) continue;
    const definition = policy.responsibilities.find(
      (candidate) => candidate.id === id,
    );
    if (!definition || !route) {
      return {
        ...blocked("unavailable-coverage", "correct-trusted-routing"),
        responsibilityId: id,
      };
    }
    const expectedKind = evaluated
      .flatMap(({ coverage }) => coverage)
      .find(([candidate]) => candidate === id)?.[1];
    if (
      (expectedKind !== undefined && definition.kind !== expectedKind) ||
      (route.designPrerequisite && definition.kind !== "support") ||
      (id === "technical-design" && !route.designPrerequisite) ||
      !isIdList(definition.evidenceIds) ||
      definition.evidenceIds.length > maxAutoEntries ||
      route.skills.some(
        (skill) => !hasReference(definition.relevantSkills, skill),
      )
    ) {
      return {
        ...blocked("invalid-coverage", "correct-trusted-routing"),
        responsibilityId: id,
      };
    }
    let phase: Phase = "delivery";
    if (route.designPrerequisite) phase = "design";
    if (definition.kind === "independent-verification") phase = "verification";
    selected.push({
      route,
      definition,
      phase,
      standalone: required.get(id) === "standalone",
    });
  }
  return { selected, decisions };
}

function intents(members: readonly Selected[]) {
  return union(
    members.flatMap(({ route }) => route.permissions),
    permissionKey,
  );
}

function canCompose(
  members: readonly Selected[],
  policy: SyntheticPlanPolicy,
  authorization: PlanAuthorization,
): SplitReason | undefined {
  if (members.some(({ standalone }) => standalone))
    return "standalone-required";
  if (
    conflicts(
      new Set(members.map(({ definition }) => definition.id)),
      policy.incompatibleResponsibilities,
    )
  ) {
    return "incompatible-responsibilities";
  }
  const permissions = intents(members);
  if (
    conflicts(
      new Set(permissions.map(({ permissionId }) => permissionId)),
      policy.incompatiblePermissions,
    )
  ) {
    return "incompatible-permissions";
  }
  // Union of needs must fit inside the intersection of grants. Never trim a need to make it fit.
  if (
    permissions.some((permission) =>
      members.some(
        ({ definition }) =>
          !hasPermissionGrant(authorization, definition.id, permission),
      ),
    )
  ) {
    return "grants-do-not-intersect";
  }
  for (const field of ["skills", "context"] as const) {
    const references = union(
      members.flatMap(({ route }) => route[field]),
      referenceKey,
    );
    if (!uniqueBy(references, ({ id }) => id))
      return "reference-version-conflict";
  }
}

function assemble(
  selected: readonly Selected[],
  policy: SyntheticPlanPolicy,
  authorization: PlanAuthorization,
  criterionIds: readonly string[],
  effort: Effort,
) {
  const assignments: Assignment[] = [];
  const grouping: AssignmentDecision[] = [];
  for (const phase of ["design", "delivery", "verification"] as const) {
    const groups: { members: Selected[]; splitReasons: SplitReason[] }[] = [];
    for (const candidate of selected.filter((entry) => entry.phase === phase)) {
      const splitReasons = new Set<SplitReason>();
      const group = groups.find(({ members }) => {
        const reason = canCompose(
          [...members, candidate],
          policy,
          authorization,
        );
        if (reason) splitReasons.add(reason);
        return reason === undefined;
      });
      if (group) group.members.push(candidate);
      else
        groups.push({
          members: [candidate],
          splitReasons: [...splitReasons].sort(),
        });
    }

    const dependsOn = assignments.map(({ id }) => id);
    for (const { members, splitReasons } of groups) {
      const id = `assignment-${assignments.length + 1}`;
      assignments.push({
        id,
        sessionId: `proposed-session-${assignments.length + 1}`,
        responsibilities: members.map(({ definition }) => ({
          id: definition.id,
          evidenceIds: definition.evidenceIds.toSorted(),
          criterionIds:
            definition.id === "implement" || definition.id === "qa"
              ? criterionIds
              : [],
        })),
        skills: union(
          members.flatMap(({ route }) => route.skills),
          referenceKey,
        ).map(reference),
        context: union(
          members.flatMap(({ route }) => route.context),
          referenceKey,
        ).map(reference),
        permissions: intents(members).map(({ scopeId, permissionId }) => ({
          scopeId,
          permissionId,
        })),
        requiredCapabilities: [
          ...new Set(
            members.flatMap(({ route }) => route.requiredCapabilities),
          ),
        ].sort(),
        effort,
        dependsOn,
      });
      let reason: AssignmentDecision["reason"] = "first-in-phase";
      if (members.length > 1) reason = "composed";
      else if (splitReasons.length > 0) reason = "separated";
      grouping.push({ assignmentId: id, phase, reason, splitReasons });
    }
  }
  return { assignments, grouping };
}

function canonicalSnapshot(item: WorkItemSnapshot): WorkItemSnapshot {
  return {
    source: {
      system: item.source.system,
      id: item.source.id,
      revision: item.source.revision,
    },
    targetId: item.targetId,
    scopeIds: item.scopeIds.toSorted(),
    criterionIds: item.criterionIds.toSorted(),
    approvalRef: item.approvalRef,
  };
}

function limitsFor(
  request: ExecutionPlan["requestedLimits"],
  ceilings: PlanLimits,
): AutoTeamRationale["limits"] {
  const requested = {
    maxAttemptsPerAssignment: request.maxAttemptsPerAssignment,
    maxDurationMs: request.maxDurationMs,
    maxConcurrency: request.maxConcurrency,
    ...(request.tokenLimit && {
      tokenLimit: {
        maxTokens: request.tokenLimit.maxTokens,
        enforcement: request.tokenLimit.enforcement,
      },
    }),
  };
  const effective = {
    maxAttemptsPerAssignment: Math.min(
      request.maxAttemptsPerAssignment,
      ceilings.maxAttemptsPerAssignment,
    ),
    maxDurationMs: Math.min(request.maxDurationMs, ceilings.maxDurationMs),
    maxConcurrency: Math.min(request.maxConcurrency, ceilings.maxConcurrency),
  };
  return {
    requested,
    effective,
    cappedByAuthorization: limitFields.filter(
      (key) => effective[key] < requested[key],
    ),
  };
}

/** Produces a synthetic proposal only; it cannot grant or dispatch execution. */
export function planAuto(
  request: unknown,
  assessment: unknown,
  routing: unknown,
  baseline: SyntheticPlanPolicy,
  authorization: unknown,
): AutoPlanResult {
  if (!isAutoPlanRequest(request)) {
    return blocked("invalid-request", "correct-request");
  }
  if (authorization === null || authorization === undefined) {
    return blocked("missing-approval", "obtain-exact-approval");
  }
  if (!isAutoAuthorization(authorization)) {
    return blocked("invalid-approval", "obtain-exact-approval");
  }
  if (!matchesApproval(request.workItem, authorization.workItem)) {
    return blocked("approval-mismatch", "obtain-exact-approval");
  }
  if (!isAutoAssessment(assessment)) {
    return blocked("invalid-assessment", "clarify-assessment");
  }
  if (!matchesApproval(assessment.workItem, authorization.workItem)) {
    return blocked("assessment-mismatch", "clarify-assessment");
  }

  const { signals } = assessment;
  for (const signalId of autoSignalIds) {
    const { state } = signals[signalId];
    if (
      signalId !== "documentation-change" &&
      (state === "unknown" || state === "conflicting")
    ) {
      return {
        ...blocked("unresolved-signal", "clarify-assessment"),
        signalId,
        state,
      };
    }
    if (signalId === "requirements-clear" && state === "absent") {
      return {
        ...blocked("insufficient-requirements", "clarify-assessment"),
        signalId,
        state,
      };
    }
  }

  if (
    !isAutoRouting(routing) ||
    baseline.requiredResponsibilities.length > maxAutoEntries ||
    baseline.incompatibleResponsibilities.length > maxAutoEntries ||
    !baseline.requiredResponsibilities.every(
      ({ id, placement }) =>
        isId(id) && (placement === "composable" || placement === "standalone"),
    ) ||
    !baseline.incompatibleResponsibilities.every(
      ([a, b]) => isId(a) && isId(b),
    ) ||
    !uniqueBy(baseline.requiredResponsibilities, ({ id }) => id) ||
    !uniqueBy(baseline.responsibilities, ({ id }) => id)
  ) {
    return blocked("invalid-routing", "correct-trusted-routing");
  }

  const active = rules.filter(
    ({ signal }) => !signal || signals[signal].state === "present",
  );
  const activeRules = new Set(active);
  const effectiveRequirements = requirementsFor(baseline, activeRules);
  const policy = { ...baseline, ...effectiveRequirements };
  const coverage = selectCoverage(
    routing,
    baseline,
    effectiveRequirements,
    activeRules,
    signals,
  );
  if ("status" in coverage) return coverage;

  const effortOrder = ["low", "medium", "high"] as const;
  const intent =
    effortOrder.findLast((effort) =>
      active.some((rule) => rule.effort === effort),
    ) ?? "low";
  const limits = limitsFor(request.requestedLimits, authorization.maxLimits);
  const workItem = canonicalSnapshot(authorization.workItem);
  const { assignments, grouping } = assemble(
    coverage.selected,
    policy,
    authorization,
    workItem.criterionIds,
    intent,
  );
  const plan: ExecutionPlan = {
    schemaVersion: 1,
    workItem,
    assignments,
    requestedLimits: limits.requested,
    effectiveLimits: limits.effective,
    effectiveRationale:
      "Compose compatible responsibilities by phase, preserve mandatory separation, and cap limits by approval.",
  };
  const validation = validateSyntheticPlan(plan, policy, authorization);
  if (!validation.valid) {
    // The validator exposes a safe structural path, not a submitted value.
    const match = /^assignments\[(\d+)\]/u.exec(validation.path);
    const assignment = match ? assignments[Number(match[1])] : undefined;
    return {
      ...blocked("invalid-generated-plan", "resolve-validation-failure"),
      validation,
      responsibilityIds: assignment?.responsibilities.map(({ id }) => id) ?? [],
    };
  }
  return {
    status: "ready",
    plan,
    effectiveRequirements,
    rationale: {
      signals: autoSignalIds.map((id) => ({
        id,
        state: signals[id].state,
        provenance: reference(signals[id].provenance),
      })),
      coverage: coverage.decisions,
      grouping,
      effort: {
        intent,
        ruleIds: active
          .filter(({ effort }) => effort === intent)
          .map(({ id }) => id),
      },
      limits,
    },
  };
}

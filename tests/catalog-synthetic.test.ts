import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it, vi } from "vitest";
import {
  foundationalSkillBudgetCeiling,
  planAuto,
  runSyntheticStory,
  validateSyntheticPlan,
  type AttemptOutcome,
  type AutoAssessment,
  type AutoSignal,
  type ExecutionPlan,
  type SyntheticPlanPolicy,
  type SyntheticWorker,
} from "../src/index.js";
import { autoStory } from "./fixtures/auto-planner.js";
import { prepareCatalogStory } from "./fixtures/catalog-story.js";

const repo = realpathSync(fileURLToPath(new URL("..", import.meta.url)));
const budget = foundationalSkillBudgetCeiling;
const skillIds = (plan: ExecutionPlan) =>
  plan.assignments.map(({ skills }) => skills.map(({ id }) => id));

it.each([
  {
    title: "lean",
    signals: {},
    expected: [["implementation"], ["acceptance-verification", "code-review"]],
  },
  {
    title: "security impact",
    signals: { "security-privacy-auth": "present" },
    expected: [
      ["implementation"],
      ["acceptance-verification", "code-review"],
      ["security-review"],
    ],
  },
  {
    title: "complex and specialist impact",
    signals: {
      "complex-change": "present",
      "customer-facing": "present",
      "critical-impact": "present",
      "data-migration": "present",
      "platform-infrastructure": "present",
      "documentation-change": "present",
    },
    expected: [
      [],
      ["implementation"],
      ["acceptance-verification", "code-review"],
      [],
      [],
      ["security-review"],
      [],
    ],
  },
] satisfies {
  title: string;
  signals: Partial<
    Record<keyof AutoAssessment["signals"], AutoSignal["state"]>
  >;
  expected: string[][];
}[])(
  "only replaces skill selection for a $title story",
  ({ signals, expected }) => {
    const seed = autoStory(signals);
    const saved = structuredClone(seed);
    const baseline = planAuto(
      seed.request,
      seed.assessment,
      seed.routing,
      seed.policy,
      seed.authorization,
    );
    const prepared = prepareCatalogStory(repo, seed, budget);
    if (baseline.status !== "ready" || prepared.status !== "prepared") {
      throw new Error(
        "Expected both versions of the fixture to plan successfully",
      );
    }
    expect(skillIds(baseline.plan).flat()).not.toContain("implementation");
    expect(skillIds(prepared.plan)).toEqual(expected);
    expect(
      prepared.manifests.map(({ skills }) => skills.map(({ ref }) => ref.id)),
    ).toEqual(expected);
    expect(prepared.policy.knownSkills.map(({ id }) => id)).toContain(
      "specification",
    );
    expect(prepared.policy.knownSkills.map(({ id }) => id)).toContain(
      "delivery",
    );

    // Whole plan/policy/authorization comparison except the intended skill fields.
    const withoutSelectedSkills = (plan: ExecutionPlan) => ({
      ...plan,
      assignments: plan.assignments.map((assignment) => ({
        ...assignment,
        skills: [],
      })),
    });
    const withoutRegisteredSkills = (policy: SyntheticPlanPolicy) => ({
      ...policy,
      knownSkills: [],
      responsibilities: policy.responsibilities.map((responsibility) => ({
        ...responsibility,
        relevantSkills: [],
      })),
    });
    expect(withoutSelectedSkills(prepared.plan)).toEqual(
      withoutSelectedSkills(baseline.plan),
    );
    expect(withoutRegisteredSkills(prepared.policy)).toEqual(
      withoutRegisteredSkills({
        ...seed.policy,
        ...baseline.effectiveRequirements,
      }),
    );
    expect(prepared.authorization).toEqual(saved.authorization);
    expect(seed).toEqual(saved);
    expect(
      validateSyntheticPlan(
        prepared.plan,
        prepared.policy,
        prepared.authorization,
      ),
    ).toEqual({ valid: true });

    const implementation = prepared.plan.assignments.find(({ skills }) =>
      skills.some(({ id }) => id === "implementation"),
    );
    const verifier = prepared.plan.assignments.find(({ skills }) =>
      skills.some(({ id }) => id === "acceptance-verification"),
    );
    expect(verifier?.responsibilities.map(({ id }) => id)).toEqual(
      expect.arrayContaining(["code-review", "qa"]),
    );
    expect(verifier?.sessionId).not.toBe(implementation?.sessionId);
    expect(verifier?.dependsOn).toContain(implementation?.id);
    const security = prepared.plan.assignments.find(({ skills }) =>
      skills.some(({ id }) => id === "security-review"),
    );
    if (expected.some((skills) => skills.includes("security-review"))) {
      expect(security?.responsibilities.map(({ id }) => id)).toEqual([
        "security-review",
      ]);
      expect(security?.dependsOn).toContain(implementation?.id);
    } else {
      expect(security).toBeUndefined();
    }
  },
);

it("keeps catalog registrations subject to exact policy and relevance checks", () => {
  const prepared = prepareCatalogStory(repo, autoStory(), budget);
  if (prepared.status !== "prepared") throw new Error("Expected catalog plan");
  const { plan, policy, authorization } = prepared;
  expect(
    validateSyntheticPlan(
      plan,
      {
        ...policy,
        knownSkills: policy.knownSkills.filter(
          ({ id }) => id !== "implementation",
        ),
      },
      authorization,
    ),
  ).toMatchObject({ valid: false, code: "unknown-or-irrelevant-skill" });
  expect(
    validateSyntheticPlan(
      plan,
      {
        ...policy,
        responsibilities: policy.responsibilities.map((entry) =>
          entry.id === "implement" ? { ...entry, relevantSkills: [] } : entry,
        ),
      },
      authorization,
    ),
  ).toMatchObject({ valid: false, code: "unknown-or-irrelevant-skill" });
});

it("does not repair stale approvals or add missing permission and context grants", () => {
  const story = autoStory();
  expect(
    prepareCatalogStory(
      repo,
      {
        ...story,
        authorization: {
          ...story.authorization,
          workItem: { ...story.authorization.workItem, approvalRef: "stale" },
        },
      },
      budget,
    ),
  ).toMatchObject({ status: "blocked", code: "approval-mismatch" });
  expect(
    prepareCatalogStory(
      repo,
      {
        ...story,
        authorization: { ...story.authorization, permissionGrants: [] },
      },
      budget,
    ),
  ).toMatchObject({
    status: "blocked",
    validation: { code: "unauthorized-permission" },
  });
  expect(
    prepareCatalogStory(
      repo,
      {
        ...story,
        authorization: { ...story.authorization, allowedContext: [] },
      },
      budget,
    ),
  ).toMatchObject({
    status: "blocked",
    validation: { code: "unauthorized-context" },
  });
});

it("does not return a partial plan when a later mandatory selection exceeds budget", () => {
  expect(
    prepareCatalogStory(repo, autoStory(), { ...budget, maxBytes: 5000 }),
  ).toEqual({
    status: "blocked",
    assignmentId: "assignment-2",
    reason: { code: "skill-budget-exceeded", resource: "bytes" },
  });
});

it("passes only checked plans into the unchanged synthetic runner and cannot waive a mandatory gate", async () => {
  const prepared = prepareCatalogStory(repo, autoStory(), budget);
  if (prepared.status !== "prepared") throw new Error("Expected catalog plan");
  const worker = vi.fn<SyntheticWorker>(
    ({ assignment, runId, assignmentId, attempt, revision, sessionId }) =>
      ({
        schemaVersion: 1,
        runId,
        assignmentId,
        attempt,
        ...(revision !== undefined && { revision }),
        ...(sessionId !== undefined && { sessionId }),
        status: "succeeded",
        usage: { input: null, cachedInput: null, output: null },
        findings: [],
        evidence: assignment.responsibilities.flatMap(({ id, evidenceIds }) =>
          evidenceIds.map((evidenceId) => ({
            responsibilityId: id,
            evidenceId,
            artifacts: [{ id: "inert-report", version: "1" }],
          })),
        ),
      }) satisfies AttemptOutcome,
  );
  const result = await runSyntheticStory({
    runId: "catalog-fixture",
    plan: prepared.plan,
    policy: prepared.policy,
    authorization: prepared.authorization,
    clock: { now: () => 0, schedule: () => () => {} },
    worker,
    quality: {
      gates: [{ id: "fixture-check" }],
      requestedMaxRevisions: 0,
      authorizedMaxRevisions: 0,
      runGate: ({ runId, gateId, revision }) => ({
        schemaVersion: 1,
        runId,
        gateId,
        revision,
        status: "failed",
        code: "fixture-failure",
        evidence: [{ id: "inert-gate-report", version: "1" }],
      }),
    },
  });
  expect(worker.mock.calls.map(([{ assignment }]) => assignment)).toEqual(
    prepared.plan.assignments,
  );
  expect(result).toMatchObject({
    status: "blocked",
    reason: { code: "gate-failed", gateId: "fixture-check" },
  });
  expect(JSON.stringify(result.events)).not.toContain(
    "## Inputs and boundaries",
  );
});

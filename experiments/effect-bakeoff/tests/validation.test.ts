import { expect, test } from "vitest";
import { syntheticIssue, syntheticResponse } from "../shared/fixtures.js";
import { validation } from "../shared/validation.js";

test.each([
  Object("major"),
  ["major"],
  { toString: () => "major" },
  { [Symbol.toPrimitive]: () => "major" },
  null,
  undefined,
  1,
  true,
])("review severity must be a permitted primitive string (%#)", (severity) => {
  for (const role of ["code-review", "qa"] as const) {
    expect(
      validation.response(role, {
        role,
        summary: "Review",
        findings: [{ severity, message: "Finding" }],
      }),
    ).toMatchObject({ ok: false, failure: { code: "invalid_response" } });
  }
});

test.each([
  new Array(1),
  Object.assign(new Array(2), { 1: "criterion" }),
  Object.assign(new Array(3), { 0: "criterion", 2: "last" }),
  Object.assign(new Array(2), { 0: "criterion" }),
])(
  "sparse issue and specification criteria are rejected (%#)",
  (acceptanceCriteria) => {
    expect(validation.issue({ ...syntheticIssue, acceptanceCriteria }).ok).toBe(
      false,
    );
    expect(
      validation.response("specification", {
        ...syntheticResponse("specification"),
        acceptanceCriteria,
      }).ok,
    ).toBe(false);
  },
);

test.each([
  new Array(1),
  Object.assign(new Array(2), { 1: { severity: "major", message: "Finding" } }),
  Object.assign(new Array(3), {
    0: { severity: "info", message: "Finding" },
    2: { severity: "minor", message: "Finding" },
  }),
])("sparse reviewer findings are rejected (%#)", (findings) => {
  for (const role of ["code-review", "qa"] as const)
    expect(
      validation.response(role, { role, summary: "Review", findings }).ok,
    ).toBe(false);
});

test("an inherited array index cannot fill an own-element hole", () => {
  const criteria: string[] = new Array(1);
  Object.setPrototypeOf(
    criteria,
    Object.assign(Object.create(Array.prototype), { 0: "inherited" }),
  );
  expect(
    validation.issue({ ...syntheticIssue, acceptanceCriteria: criteria }).ok,
  ).toBe(false);
});

test("all existing valid fixtures and dense empty review findings remain valid", () => {
  expect(validation.issue(syntheticIssue).ok).toBe(true);
  for (const role of ["specification", "builder", "code-review", "qa"] as const)
    expect(validation.response(role, syntheticResponse(role)).ok).toBe(true);
});

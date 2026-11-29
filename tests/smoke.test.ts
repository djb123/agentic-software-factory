import { expect, test } from "vitest";
import { factoryName } from "../src/index.js";

test("loads the factory TypeScript module", () => {
  expect(factoryName).toBe("Agentic Software Factory");
});

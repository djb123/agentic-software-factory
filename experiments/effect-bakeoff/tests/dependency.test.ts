import { Context, Effect, Fiber, Layer, Schedule } from "effect";
import { expect, test } from "vitest";

/** Dependency/ESM smoke probe only; this does not implement either workflow. */
test("pinned Effect v4 stable core imports and executes on the repository toolchain", async () => {
  const value: Effect.Effect<number> = Effect.succeed(42);
  expect(await Effect.runPromise(value)).toBe(42);
  for (const api of [
    Context.Service,
    Layer.succeed,
    Schedule.recurs,
    Fiber.interrupt,
    Effect.acquireRelease,
    Effect.timeout,
    Effect.tryPromise,
    Effect.forkChild,
    Effect.all,
  ])
    expect(typeof api).toBe("function");
});

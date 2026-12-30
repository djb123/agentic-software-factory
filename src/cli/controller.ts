import { type SimulationPolicy } from "../discovery/policy.js";
import { hasFields } from "../domain/boundary.js";
import type { WorkItemSnapshot } from "../domain/contracts.js";
import { discoveryActions } from "../discovery/contracts.js";
import type {
  DiscoveryBlockerCode,
  DiscoveryView,
} from "../discovery/contracts.js";
import { openSyntheticPublication } from "../discovery/publication.js";
import type { SyntheticReviewPreview } from "../discovery/publication.js";
import type { scenario } from "./fixtures.js";
import { sessionLimits } from "./fixtures.js";

interface Blocker {
  readonly code: string;
  readonly nextAction: string;
}

export interface InteractionResult {
  readonly view: DiscoveryView;
  readonly blocker?: Blocker;
  readonly discussion?: NonNullable<DiscoveryView["nextQuestion"]>;
  readonly preview?: SyntheticReviewPreview;
  readonly inspectDraft?: true;
  readonly recorded?: "content" | "publication";
  readonly snapshot?: WorkItemSnapshot;
}

export interface InteractionEvent {
  readonly expectedRevision: number;
  readonly elapsedMs: number;
  readonly action: unknown;
}

const discoveryCommands = new Set([
  "answer",
  "discuss",
  "defer",
  "revisit",
  "begin-proposal",
  "cancel",
]);

const reviewCommands = new Set([
  "review",
  "approve",
  "authorize",
  "publish",
  "verify",
]);

function discoveryBlocker(code: DiscoveryBlockerCode): Blocker {
  return { code, nextAction: discoveryActions[code] };
}

/** One trusted controller shared by terminal interaction and scripted replay. */
export function openInteraction(
  fixture: Omit<ReturnType<typeof scenario>, "propose"> & {
    propose(view: DiscoveryView): unknown;
  },
  limits = sessionLimits,
  policy?: SimulationPolicy,
) {
  const opened = openSyntheticPublication(
    fixture.intake,
    limits,
    fixture.adapter,
    fixture.baseline,
    policy,
  );
  if (!opened.ok) throw new Error(opened.blocker.code);

  const { session, review } = opened;
  const identity = session.read(0).expected;
  let preview: SyntheticReviewPreview | null = null;
  let approval: unknown = null;
  let authorization: unknown = null;

  function perform({
    expectedRevision,
    elapsedMs,
    action,
  }: InteractionEvent): InteractionResult {
    const view = session.read(elapsedMs);
    const expected = { ...identity, revision: expectedRevision };

    function run(command: unknown): InteractionResult {
      const result = session.dispatch(command, elapsedMs);
      if (!result.ok)
        return { view: session.read(elapsedMs), blocker: result.blocker };
      return {
        view: result.view,
        ...(result.discussion ? { discussion: result.discussion } : {}),
      };
    }

    if (
      action === null ||
      typeof action !== "object" ||
      !("type" in action) ||
      typeof action.type !== "string" ||
      Object.hasOwn(action, "expected")
    ) {
      return { view, blocker: discoveryBlocker("invalid-command") };
    }
    // Leave command-specific payload validation to the discovery owner.
    if (discoveryCommands.has(action.type)) return run({ ...action, expected });
    if (!hasFields(action, ["type"]))
      return { view, blocker: discoveryBlocker("invalid-command") };
    if (expectedRevision !== view.expected.revision) {
      return { view, blocker: discoveryBlocker("stale-revision") };
    }

    if (action.type === "respond") {
      return run({
        type: "submit-proposal",
        expected,
        payload: view.pending ? fixture.propose(view) : null,
      });
    }
    if (action.type === "status") {
      const blocker = view.blockers.find(
        ({ code }) =>
          code === "invalid-time" ||
          code === "time-limit" ||
          code === "cancelled",
      );
      return blocker ? { view, blocker } : { view };
    }
    if (!reviewCommands.has(action.type)) {
      return { view, blocker: discoveryBlocker("invalid-command") };
    }

    if (action.type === "review") {
      const result = review.prepareReview(elapsedMs);
      if (!result.ok) {
        return {
          view,
          blocker: result.blocker,
          ...(view.draft ? { inspectDraft: true } : {}),
        };
      }
      if (result.value !== preview) {
        preview = result.value;
        approval = null;
        authorization = null;
      }
      // The owner compares object identity. It never receives this display copy.
      return { view, preview: structuredClone(preview) };
    }

    if (action.type === "approve") {
      const result = review.approveContent(preview, elapsedMs);
      if (!result.ok) return { view, blocker: result.blocker };
      approval = result.value;
      return { view, recorded: "content" };
    }
    if (action.type === "authorize") {
      const result = review.authorizePublication(preview, approval, elapsedMs);
      if (!result.ok) return { view, blocker: result.blocker };
      authorization = result.value;
      return { view, recorded: "publication" };
    }

    const result =
      action.type === "publish"
        ? review.publish(preview, authorization, elapsedMs)
        : review.verifyBaseline(preview, elapsedMs);
    return result.ok
      ? { view, snapshot: result.value.workItem }
      : { view, blocker: result.blocker };
  }

  return { read: session.read, perform };
}

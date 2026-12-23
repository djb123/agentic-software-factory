import type { FixtureId } from "../cli/fixtures.js";
import type { sessionStatus } from "../discovery/status.js";
import type { DiscoveryAnswer } from "../discovery/contracts.js";

export interface SessionTiming {
  schemaVersion: 2;
  cooldownRemainingMs: number;
  idleGeneration: number;
  idleRemainingMs: number;
  absoluteRemainingMs: number;
  sample?: { sessionId: string; remainingMs: number };
}

export interface ControlRoomState {
  timing: SessionTiming;
  schemaVersion: 1;
  simulation: true;
  version: number;
  readiness: {
    runtime: string;
    launcher: "ready";
    uiBuild: "matched";
    terminal: "interactive";
    fixtures: "local";
    integrations: "unavailable";
    credentials: "unchecked";
  };
  current: Sample | null;
  previous: { sessionId: string; outcome: "cancelled" | "expired" } | null;
  activity: {
    sessionId: string;
    version: number;
    kind: Intent["type"] | "expired";
  }[];
  receipts: Receipt[];
}

export interface PairReply {
  bearer: string;
  expiresInMs: number;
}

export type Intent =
  | { type: "start-demo"; fixtureId: FixtureId }
  | { type: "cancel" }
  | { type: "draft" }
  | { type: "review" }
  | { type: "discuss" | "revisit" | "refresh"; questionId: string }
  | { type: "defer"; questionId: string; reason?: string }
  | { type: "answer"; questionId: string; answer: DiscoveryAnswer };
export interface Command {
  requestId: string;
  expectedVersion: number;
  sessionId: string | null;
  expectedRevision: number | null;
  action: Intent;
}
export interface Receipt {
  requestId: string;
  version: number;
  outcome: "blocked" | "accepted";
  code?: string;
}
export interface Sample extends ReturnType<typeof sessionStatus> {
  sessionId: string;
  fixtureId: FixtureId;
  revision: number;
  request: string;
  steps: Step[];
}
import type { SyntheticIssueContent } from "../discovery/synthetic-issue.js";
import type {
  DiscoveryQuestion,
  DiscoveryEvidence,
  SpecificationChanges,
  SpecificationContent,
} from "../discovery/contracts.js";
export interface Step {
  question: DiscoveryQuestion;
  waiting: string[];
  impact: string[];
  status: Sample["decisions"][number]["status"];
  recorded?: string;
}
export interface Review {
  kind: "review";
  operation: "create" | "update" | "verify";
  displaySequence: number | null;
  issue: SyntheticIssueContent;
  evidence: readonly DiscoveryEvidence[];
  scopeChanges: SpecificationChanges;
  criterionChanges: SpecificationChanges;
  previous: SpecificationContent | null;
  content: SpecificationContent;
  provisional: readonly string[];
}
export type Detail =
  | Review
  | { kind: "discussion"; evidence: readonly DiscoveryEvidence[] }
  | { kind: "blocked"; nextAction: string };
export interface CommandReply {
  state: ControlRoomState;
  receipt?: Receipt;
  detail?: Detail;
  code?: string;
}

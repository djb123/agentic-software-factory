export interface SessionTiming {
  schemaVersion: 1;
  idleGeneration: number;
  idleRemainingMs: number;
  absoluteRemainingMs: number;
  sample?: { sessionId: string; remainingMs: number };
}

export interface ControlRoomState {
  timing: SessionTiming;
  schemaVersion: 1;
  simulation: true;
  version: 0;
  readiness: {
    runtime: string;
    launcher: "ready";
    uiBuild: "matched";
    terminal: "interactive";
    fixtures: "cli-only";
    integrations: "unavailable";
    credentials: "unchecked";
  };
  current: null;
  previous: null;
  activity: [];
  receipts: [];
}

export interface PairReply {
  bearer: string;
  expiresInMs: number;
}

import type {
  ControlRoomState,
  Detail,
  Intent,
  Receipt,
} from "../control-room/protocol.js";

export type DesktopState = Omit<
  ControlRoomState,
  "timing" | "readiness" | "schemaVersion" | "simulation"
> & { nextNumber: string | null };
export type Reply = { receipt?: Receipt; detail?: Detail; code?: string };
export type Input = {
  number: string;
  expectedVersion: number;
  sessionId: string | null;
  expectedRevision: number | null;
  args: Record<string, unknown>;
};
export const operations = [
  "start",
  "discuss",
  "answer",
  "defer",
  "revisit",
  "refresh",
  "draft",
  "review",
  "cancel",
] as const;
export type Operation = (typeof operations)[number];
export type DesktopBridge = { state(): Promise<DesktopState | null> } & Record<
  Operation,
  (input: Input) => Promise<Reply | null>
>;
export function actionType(op: Operation): Intent["type"] {
  return op === "start" ? "start-demo" : op;
}

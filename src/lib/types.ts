// Shared types for the multi-download queue.

import type { CompletePayload, ProgressPayload } from "./tauri";

export type QueueItemPhase =
  | "idle"
  | "fetching"
  | "ready"
  | "queued"
  | "downloading"
  | "done"
  | "error";

export interface QueueItem {
  id: string;
  url: string;
  phase: QueueItemPhase;
  title: string | null;
  availableHeights: number[];
  selectedHeight: number | null;
  progress: ProgressPayload | null;
  result: CompletePayload | null;
  errorMsg: string | null;
}

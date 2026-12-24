import type { Meta, Progress } from "./tauri";

export type Phase = "fetching" | "ready" | "queued" | "downloading" | "done" | "error";

export interface QueueItem extends Meta {
  id: string;
  url: string;
  phase: Phase;
  title: string;
  heights: number[];
  /** `null` = best available. */
  height: number | null;
  progress: Progress | null;
  filename: string;
  path: string;
  errorMsg: string;
}

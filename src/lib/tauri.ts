import { invoke } from "@tauri-apps/api/core";

// Check if running inside the Tauri WebView environment
export const isTauri = typeof window !== "undefined" && typeof (window as any).__TAURI_INTERNALS__ !== "undefined";

// ── Payload types (must mirror Rust event structs exactly) ────────────────────

export interface VideoInfo {
  title: string;
  availableHeights: number[];
}

export interface ProgressPayload {
  percent: number;
  speed: string;
  eta: string;
  downloaded: string;
  total: string;
}

export interface CompletePayload {
  path: string;
  filename: string;
}

export interface ErrorPayload {
  message: string;
}

// ── Commands ──────────────────────────────────────────────────────────────────

export const fetchFormats = (url: string): Promise<VideoInfo> => {
  if (!isTauri) {
    return Promise.reject(
      new Error("Tauri IPC is not available. Make sure you are running the desktop app, not a browser.")
    );
  }
  return invoke("fetch_formats", { url });
};

export const startDownload = (
  url: string,
  height: number,
  outDir: string,
): Promise<void> => {
  if (!isTauri) {
    return Promise.reject(
      new Error("Tauri IPC is not available. Make sure you are running the desktop app, not a browser.")
    );
  }
  return invoke("start_download", { url, height, outDir });
};

export const cancelDownload = (): Promise<void> => {
  if (!isTauri) {
    return Promise.reject(
      new Error("Tauri IPC is not available. Make sure you are running the desktop app, not a browser.")
    );
  }
  return invoke("cancel_download");
};

export const getDownloadsDir = (): Promise<string> => {
  if (!isTauri) {
    return Promise.resolve("Downloads");
  }
  return invoke("get_downloads_dir");
};

export const selectDirectory = (): Promise<string | null> => {
  if (!isTauri) {
    return Promise.resolve(null);
  }
  return invoke("select_directory");
};

// useDownload — state machine hook for the full download lifecycle.
//
// EVENT LISTENER DESIGN:
//   listen() from @tauri-apps/api/event calls window.__TAURI_INTERNALS__
//   synchronously inside an async function. Calling it at component mount
//   (via useEffect) races with Tauri's webview IPC injection and throws
//   "Cannot read properties of undefined (reading 'transformCallback')".
//
//   Fix: register listeners lazily inside `download()`, called only after
//   the user clicks Download — at which point Tauri is fully initialized.
//   Tear them down immediately when done / error / cancel fires.

import { useCallback, useEffect, useReducer, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  type CompletePayload,
  type ErrorPayload,
  type ProgressPayload,
  type VideoInfo,
  cancelDownload,
  fetchFormats,
  getDownloadsDir,
  startDownload,
  selectDirectory,
  isTauri,
} from "../lib/tauri";

// ── State machine ─────────────────────────────────────────────────────────────

export type Phase =
  | "idle"
  | "fetching"
  | "ready"
  | "downloading"
  | "done"
  | "error";

export interface DownloadState {
  phase: Phase;
  url: string;
  info: VideoInfo | null;
  selectedHeight: number | null;
  progress: ProgressPayload | null;
  result: CompletePayload | null;
  errorMsg: string | null;
  saveDir: string;
}

type Action =
  | { type: "SET_URL"; url: string }
  | { type: "FETCH_START"; url: string }
  | { type: "FETCH_OK"; info: VideoInfo }
  | { type: "FETCH_ERR"; msg: string }
  | { type: "SELECT"; height: number }
  | { type: "DOWNLOAD_START" }
  | { type: "PROGRESS"; payload: ProgressPayload }
  | { type: "COMPLETE"; payload: CompletePayload }
  | { type: "ERROR"; msg: string }
  | { type: "SET_SAVE_DIR"; path: string }
  | { type: "RESET" };

const initial: DownloadState = {
  phase: "idle",
  url: "",
  info: null,
  selectedHeight: null,
  progress: null,
  result: null,
  errorMsg: null,
  saveDir: "",
};

function reducer(s: DownloadState, a: Action): DownloadState {
  switch (a.type) {
    case "SET_URL":
      return { ...initial, url: a.url, saveDir: s.saveDir };
    case "FETCH_START":
      return { ...s, phase: "fetching", url: a.url, info: null, errorMsg: null };
    case "FETCH_OK":
      return {
        ...s,
        phase: "ready",
        info: a.info,
        selectedHeight: a.info.availableHeights[0] ?? null,
      };
    case "FETCH_ERR":
      return { ...s, phase: "error", errorMsg: a.msg };
    case "SELECT":
      return { ...s, selectedHeight: a.height };
    case "DOWNLOAD_START":
      return { ...s, phase: "downloading", progress: null };
    case "PROGRESS":
      return { ...s, progress: a.payload };
    case "COMPLETE":
      return { ...s, phase: "done", result: a.payload };
    case "ERROR":
      return { ...s, phase: "error", errorMsg: a.msg };
    case "SET_SAVE_DIR":
      return { ...s, saveDir: a.path };
    case "RESET":
      return { ...initial, saveDir: s.saveDir };
  }
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useDownload() {
  const [state, dispatch] = useReducer(reducer, initial);

  // Holds the three unlisten functions for the active download.
  // Stored in a ref so cancel() can reach them without stale closure issues.
  const unlistenRef = useRef<Array<() => void>>([]);

  // Load the initial save directory on mount.
  useEffect(() => {
    const initSaveDir = async () => {
      const stored = localStorage.getItem("motion_save_dir");
      if (stored) {
        dispatch({ type: "SET_SAVE_DIR", path: stored });
      } else {
        try {
          const dir = await getDownloadsDir();
          localStorage.setItem("motion_save_dir", dir);
          dispatch({ type: "SET_SAVE_DIR", path: dir });
        } catch (e) {
          dispatch({ type: "SET_SAVE_DIR", path: "Downloads" });
        }
      }
    };
    initSaveDir();
  }, []);

  // Tear down all active event listeners.
  const releaseListeners = useCallback(() => {
    const fns = unlistenRef.current;
    unlistenRef.current = [];
    fns.forEach((fn) => fn());
  }, []);

  const setUrl = useCallback((url: string) => {
    dispatch({ type: "SET_URL", url });
  }, []);

  const probe = useCallback(async (url: string) => {
    dispatch({ type: "FETCH_START", url });
    try {
      const info = await fetchFormats(url);
      if (info.availableHeights.length === 0) {
        dispatch({ type: "FETCH_ERR", msg: "No supported resolutions found." });
      } else {
        dispatch({ type: "FETCH_OK", info });
      }
    } catch (e) {
      dispatch({ type: "FETCH_ERR", msg: String(e) });
    }
  }, []);

  const selectHeight = useCallback((h: number) => {
    dispatch({ type: "SELECT", height: h });
  }, []);

  const changeSaveDir = useCallback(async () => {
    try {
      const dir = await selectDirectory();
      if (dir) {
        localStorage.setItem("motion_save_dir", dir);
        dispatch({ type: "SET_SAVE_DIR", path: dir });
      }
    } catch (e) {
      console.error("Failed to select directory:", e);
    }
  }, []);

  const download = useCallback(
    async (url: string, height: number) => {
      dispatch({ type: "DOWNLOAD_START" });

      if (!isTauri) {
        dispatch({
          type: "ERROR",
          msg: "Tauri IPC is not available. Please run Motion as a desktop app.",
        });
        return;
      }

      try {
        // Register listeners RIGHT BEFORE invoking the download command.
        // At this point, Tauri is fully initialized (the user had to interact
        // to get here), so window.__TAURI_INTERNALS__ is guaranteed to exist.
        const [unlistenProgress, unlistenComplete, unlistenError] =
          await Promise.all([
            listen<ProgressPayload>("download:progress", (e) => {
              dispatch({ type: "PROGRESS", payload: e.payload });
            }),
            listen<CompletePayload>("download:complete", (e) => {
              releaseListeners();
              dispatch({ type: "COMPLETE", payload: e.payload });
            }),
            listen<ErrorPayload>("download:error", (e) => {
              releaseListeners();
              dispatch({ type: "ERROR", msg: e.payload.message });
            }),
          ]);

        unlistenRef.current = [unlistenProgress, unlistenComplete, unlistenError];

        const outDir = state.saveDir || (await getDownloadsDir());
        await startDownload(url, height, outDir);
      } catch (e) {
        releaseListeners();
        dispatch({ type: "ERROR", msg: String(e) });
      }
    },
    [state.saveDir, releaseListeners],
  );

  const cancel = useCallback(() => {
    cancelDownload().catch(() => {});
    releaseListeners();
    dispatch({ type: "RESET" });
  }, [releaseListeners]);

  const reset = useCallback(() => {
    releaseListeners();
    dispatch({ type: "RESET" });
  }, [releaseListeners]);

  return {
    state,
    setUrl,
    probe,
    selectHeight,
    changeSaveDir,
    download,
    cancel,
    reset,
  };
}

// useQueue — multi-download queue orchestration hook.
//
// Manages an array of QueueItem states via useReducer, runs one
// download at a time through the Tauri backend, and auto-advances
// through the queue when each item completes.
//
// EVENT LISTENER DESIGN (preserved from useDownload):
//   Listeners are registered lazily right before each download starts
//   and torn down on completion/error/cancel so that Tauri IPC is
//   guaranteed to be initialized.

import { useCallback, useEffect, useReducer, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  type CompletePayload,
  type ErrorPayload,
  type ProgressPayload,
  cancelDownload,
  fetchFormats,
  getDownloadsDir,
  startDownload,
  selectDirectory,
  isTauri,
  type FormatOption,
} from "../lib/tauri";
import type { QueueItem, QueueItemPhase } from "../lib/types";

// ── State ────────────────────────────────────────────────────────────────────

interface QueueState {
  items: QueueItem[];
  activeId: string | null;
  saveDir: string;
  isRunning: boolean;
}

// ── Actions ──────────────────────────────────────────────────────────────────

type QueueAction =
  | { type: "FETCH_START"; id: string; url: string }
  | { type: "FETCH_OK"; id: string; title: string; formats: FormatOption[]; selectedFormat: FormatOption }
  | { type: "FETCH_ERR"; id: string; msg: string }
  | { type: "SELECT_FORMAT"; id: string; format: FormatOption }
  | { type: "REMOVE_ITEM"; id: string }
  | { type: "START_QUEUE" }
  | { type: "DOWNLOAD_START"; id: string }
  | { type: "PROGRESS"; payload: ProgressPayload }
  | { type: "COMPLETE"; payload: CompletePayload }
  | { type: "DOWNLOAD_ERROR"; msg: string }
  | { type: "CANCEL_ACTIVE" }
  | { type: "STOP_QUEUE" }
  | { type: "SET_SAVE_DIR"; path: string }
  | { type: "RETRY_ITEM"; id: string };

// ── Helpers ──────────────────────────────────────────────────────────────────

const initial: QueueState = {
  items: [],
  activeId: null,
  saveDir: "",
  isRunning: false,
};

function updateItem(
  items: QueueItem[],
  id: string,
  patch: Partial<QueueItem>,
): QueueItem[] {
  return items.map((item) =>
    item.id === id ? { ...item, ...patch } : item,
  );
}

/** Create a fresh QueueItem or reset an existing one into `fetching`. */
function upsertFetching(
  items: QueueItem[],
  id: string,
  url: string,
): QueueItem[] {
  const blank: Partial<QueueItem> = {
    url,
    phase: "fetching" as QueueItemPhase,
    errorMsg: null,
    title: null,
    formats: [],
    selectedFormat: null,
    isAutoSelected: false,
    progress: null,
    result: null,
  };

  if (items.some((i) => i.id === id)) {
    return updateItem(items, id, blank);
  }

  return [
    ...items,
    {
      id,
      url,
      phase: "fetching",
      title: null,
      formats: [],
      selectedFormat: null,
      isAutoSelected: false,
      progress: null,
      result: null,
      errorMsg: null,
    },
  ];
}

// ── Reducer ──────────────────────────────────────────────────────────────────

function determineBestFormat(formats: FormatOption[], preferredHeight: number | null): FormatOption {
  if (formats.length === 0) throw new Error("No formats");
  if (preferredHeight === null) return formats[0]; // best available

  // 1. Exact match
  const exact = formats.find(f => f.height === preferredHeight);
  if (exact) return exact;

  // 2. Closest lower quality
  const lower = formats
    .filter(f => f.height !== null && f.height < preferredHeight)
    .sort((a, b) => (b.height as number) - (a.height as number));
  if (lower.length > 0) return lower[0];

  // 3. Closest higher quality
  const higher = formats
    .filter(f => f.height !== null && f.height > preferredHeight)
    .sort((a, b) => (a.height as number) - (b.height as number));
  if (higher.length > 0) return higher[0];

  // 4. Fallback to best available
  return formats[0];
}

function reducer(state: QueueState, action: QueueAction): QueueState {
  switch (action.type) {
    // ── Probing lifecycle ────────────────────────────────────────────────
    case "FETCH_START":
      return {
        ...state,
        items: upsertFetching(state.items, action.id, action.url),
      };

    case "FETCH_OK": {
      // Auto-queue if the queue runner is already active.
      const phase: QueueItemPhase = state.isRunning ? "queued" : "ready";
      return {
        ...state,
        items: updateItem(state.items, action.id, {
          phase,
          title: action.title,
          formats: action.formats,
          selectedFormat: action.selectedFormat,
          isAutoSelected: true,
        }),
      };
    }

    case "FETCH_ERR":
      return {
        ...state,
        items: updateItem(state.items, action.id, {
          phase: "error",
          errorMsg: action.msg,
        }),
      };

    // ── Per-item controls ────────────────────────────────────────────────
    case "SELECT_FORMAT":
      return {
        ...state,
        items: updateItem(state.items, action.id, {
          selectedFormat: action.format,
          isAutoSelected: false,
        }),
      };

    case "REMOVE_ITEM":
      return {
        ...state,
        items: state.items.filter((i) => i.id !== action.id),
      };

    case "RETRY_ITEM":
      return {
        ...state,
        items: updateItem(state.items, action.id, {
          phase: "idle",
          errorMsg: null,
          progress: null,
          result: null,
        }),
      };

    // ── Queue lifecycle ──────────────────────────────────────────────────
    case "START_QUEUE":
      return {
        ...state,
        isRunning: true,
        items: state.items.map((item) =>
          item.phase === "ready"
            ? { ...item, phase: "queued" as QueueItemPhase }
            : item,
        ),
      };

    case "DOWNLOAD_START":
      return {
        ...state,
        activeId: action.id,
        items: updateItem(state.items, action.id, {
          phase: "downloading",
          progress: null,
        }),
      };

    case "PROGRESS":
      if (!state.activeId) return state;
      return {
        ...state,
        items: updateItem(state.items, state.activeId, {
          progress: action.payload,
        }),
      };

    case "COMPLETE":
      if (!state.activeId) return state;
      return {
        ...state,
        activeId: null,
        items: updateItem(state.items, state.activeId, {
          phase: "done",
          result: action.payload,
        }),
      };

    case "DOWNLOAD_ERROR":
      if (!state.activeId) return state;
      return {
        ...state,
        activeId: null,
        items: updateItem(state.items, state.activeId, {
          phase: "error",
          errorMsg: action.msg,
        }),
      };

    case "CANCEL_ACTIVE":
      return {
        ...state,
        activeId: null,
        isRunning: false,
        items: state.items.map((item) => {
          if (item.id === state.activeId) {
            return {
              ...item,
              phase: "error" as QueueItemPhase,
              errorMsg: "Cancelled by user.",
            };
          }
          // Un-queue pending items back to ready.
          if (item.phase === "queued") {
            return { ...item, phase: "ready" as QueueItemPhase };
          }
          return item;
        }),
      };

    case "STOP_QUEUE":
      return { ...state, isRunning: false };

    case "SET_SAVE_DIR":
      return { ...state, saveDir: action.path };

    default:
      return state;
  }
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export function useQueue() {
  const [state, dispatch] = useReducer(reducer, initial);
  const unlistenRef = useRef<Array<() => void>>([]);
  const startingRef = useRef(false);

  // ── Load saved directory on mount ──────────────────────────────────────
  useEffect(() => {
    const init = async () => {
      const stored = localStorage.getItem("motion_save_dir");
      if (stored) {
        dispatch({ type: "SET_SAVE_DIR", path: stored });
      } else {
        try {
          const dir = await getDownloadsDir();
          localStorage.setItem("motion_save_dir", dir);
          dispatch({ type: "SET_SAVE_DIR", path: dir });
        } catch {
          dispatch({ type: "SET_SAVE_DIR", path: "Downloads" });
        }
      }
    };
    init();
  }, []);

  // ── Listener management ────────────────────────────────────────────────
  const releaseListeners = useCallback(() => {
    const fns = unlistenRef.current;
    unlistenRef.current = [];
    fns.forEach((fn) => fn());
  }, []);

  // ── Start a single download (called by the queue runner) ───────────────
  const startItemDownload = useCallback(
    async (item: QueueItem) => {
      if (!item.selectedFormat) return;

      dispatch({ type: "DOWNLOAD_START", id: item.id });

      if (!isTauri) {
        dispatch({
          type: "DOWNLOAD_ERROR",
          msg: "Tauri IPC is not available. Please run Motion as a desktop app.",
        });
        return;
      }

      try {
        const [unProg, unComp, unErr] = await Promise.all([
          listen<ProgressPayload>("download:progress", (e) => {
            dispatch({ type: "PROGRESS", payload: e.payload });
          }),
          listen<CompletePayload>("download:complete", (e) => {
            releaseListeners();
            dispatch({ type: "COMPLETE", payload: e.payload });
          }),
          listen<ErrorPayload>("download:error", (e) => {
            releaseListeners();
            dispatch({ type: "DOWNLOAD_ERROR", msg: e.payload.message });
          }),
        ]);

        unlistenRef.current = [unProg, unComp, unErr];

        const outDir = state.saveDir || (await getDownloadsDir());
        await startDownload(
          item.url,
          item.selectedFormat.formatId,
          outDir,
          item.title || "Unknown Video",
          item.selectedFormat.ext
        );
      } catch (e) {
        releaseListeners();
        dispatch({ type: "DOWNLOAD_ERROR", msg: String(e) });
      }
    },
    [state.saveDir, releaseListeners],
  );

  // ── Queue runner ───────────────────────────────────────────────────────
  // When the queue is running and no download is active, start the next
  // queued item.  Uses a ref guard to prevent double-starts.
  useEffect(() => {
    if (!state.isRunning || state.activeId || startingRef.current) return;

    const next = state.items.find((i) => i.phase === "queued");
    if (next) {
      startingRef.current = true;
      startItemDownload(next).finally(() => {
        startingRef.current = false;
      });
    } else {
      // Nothing left to download; stop the queue unless items are still
      // being probed (they'll auto-queue via FETCH_OK when isRunning).
      const hasFetching = state.items.some((i) => i.phase === "fetching");
      if (!hasFetching) {
        dispatch({ type: "STOP_QUEUE" });
      }
    }
  }, [state.isRunning, state.activeId, state.items, startItemDownload]);

  // ── Public actions ─────────────────────────────────────────────────────

  const probeUrl = useCallback(async (id: string, url: string) => {
    dispatch({ type: "FETCH_START", id, url });
    try {
      const info = await fetchFormats(url);
      if (info.formats.length === 0) {
        dispatch({
          type: "FETCH_ERR",
          id,
          msg: "No supported media formats found.",
        });
      } else {
        const rawPref = localStorage.getItem("motion_preferred_height");
        const prefHeight = rawPref ? parseInt(rawPref, 10) : null;
        const selectedFormat = determineBestFormat(info.formats, prefHeight);
        dispatch({
          type: "FETCH_OK",
          id,
          title: info.title,
          formats: info.formats,
          selectedFormat,
        });
      }
    } catch (e) {
      dispatch({ type: "FETCH_ERR", id, msg: String(e) });
    }
  }, []);

  const selectFormat = useCallback((id: string, format: FormatOption) => {
    if (format.height !== null) {
      localStorage.setItem("motion_preferred_height", format.height.toString());
    }
    dispatch({ type: "SELECT_FORMAT", id, format });
  }, []);

  const removeItem = useCallback((id: string) => {
    dispatch({ type: "REMOVE_ITEM", id });
  }, []);

  const retryItem = useCallback(
    async (id: string) => {
      const item = state.items.find((i) => i.id === id);
      if (!item?.url) return;
      // Re-probe from scratch.
      dispatch({ type: "FETCH_START", id, url: item.url });
      try {
        const info = await fetchFormats(item.url);
        if (info.formats.length === 0) {
          dispatch({
            type: "FETCH_ERR",
            id,
            msg: "No supported media formats found.",
          });
        } else {
          const rawPref = localStorage.getItem("motion_preferred_height");
          const prefHeight = rawPref ? parseInt(rawPref, 10) : null;
          const selectedFormat = determineBestFormat(info.formats, prefHeight);
          dispatch({
            type: "FETCH_OK",
            id,
            title: info.title,
            formats: info.formats,
            selectedFormat,
          });
        }
      } catch (e) {
        dispatch({ type: "FETCH_ERR", id, msg: String(e) });
      }
    },
    [state.items],
  );

  const startQueue = useCallback(() => {
    dispatch({ type: "START_QUEUE" });
  }, []);

  const cancelActive = useCallback(() => {
    cancelDownload().catch(() => {});
    releaseListeners();
    dispatch({ type: "CANCEL_ACTIVE" });
  }, [releaseListeners]);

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

  const getItem = useCallback(
    (id: string): QueueItem | null => {
      return state.items.find((i) => i.id === id) ?? null;
    },
    [state.items],
  );

  // ── Derived values ─────────────────────────────────────────────────────
  const readyCount = state.items.filter((i) => i.phase === "ready").length;
  const doneCount = state.items.filter((i) => i.phase === "done").length;
  const activeCount = state.items.filter(
    (i) => i.phase === "queued" || i.phase === "downloading",
  ).length;

  return {
    items: state.items,
    activeId: state.activeId,
    saveDir: state.saveDir,
    isRunning: state.isRunning,
    hasReadyItems: readyCount > 0,
    readyCount,
    doneCount,
    activeCount,
    totalCount: state.items.length,

    getItem,
    probeUrl,
    selectFormat,
    removeItem,
    retryItem,
    startQueue,
    cancelActive,
    changeSaveDir,
  };
}

export type UseQueueReturn = ReturnType<typeof useQueue>;

// Download queue: probes URLs, then runs up to MAX_PARALLEL downloads at once.

import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import * as api from "../lib/tauri";
import type { QueueItem } from "../lib/types";

const MAX_PARALLEL = 2;
const DIR_KEY = "motion_save_dir";
const HEIGHT_KEY = "motion_preferred_height";
/** Playlist entries are not probed one by one, so they offer the usual heights. */
const PLAYLIST_HEIGHTS = [2160, 1440, 1080, 720, 480, 360];

const blankItem = (id: string, url: string): QueueItem => ({
  id, url, phase: "fetching", title: "", heights: [], height: null,
  progress: null, filename: "", path: "", errorMsg: "",
  thumbnail: null, duration: null, author: null,
});

const preferredHeight = () => Number(localStorage.getItem(HEIGHT_KEY)) || null;

/** The preferred height, else the closest lower one, else the best. */
function pickHeight(heights: number[]): number | null {
  const preferred = preferredHeight() ?? Infinity;
  return heights.find((h) => h <= preferred) ?? heights[0] ?? null;
}

export function useQueue() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [isRunning, setRunning] = useState(false);
  const [saveDir, setSaveDir] = useState("");
  const [setupStatus, setSetupStatus] = useState("");
  const [signedIn, setSignedIn] = useState(false);

  const patch = useCallback((id: string, changes: Partial<QueueItem>) => {
    setItems((all) => all.map((i) => (i.id === id ? { ...i, ...changes } : i)));
  }, []);

  useEffect(() => {
    if (!api.isTauri) return;
    const unlisten = [
      listen<api.Progress>("download:progress", (e) => patch(e.payload.id, { progress: e.payload })),
      listen<string>("setup:status", (e) => setSetupStatus(e.payload)),
      listen<boolean>("youtube:session", (e) => setSignedIn(e.payload)),
    ];
    // Listen first, so no setup message is missed.
    Promise.all(unlisten).then(() => api.setup()).catch(() => {});

    api.youtubeSignedIn().then(setSignedIn).catch(console.error);

    const stored = localStorage.getItem(DIR_KEY);
    if (stored) setSaveDir(stored);
    else api.getDownloadsDir().then(setSaveDir).catch(console.error);

    return () => unlisten.forEach((p) => p.then((fn) => fn()));
  }, [patch]);

  const probe = useCallback(
    async (id: string, url: string) => {
      const blank = blankItem(id, url);
      setItems((all) =>
        all.some((i) => i.id === id) ? all.map((i) => (i.id === id ? blank : i)) : [...all, blank],
      );
      try {
        const { title, heights, entries, thumbnail, duration, author } = await api.fetchFormats(id, url);
        const meta = { thumbnail, duration, author };
        if (!entries.length) {
          patch(id, { phase: "ready", title, heights, height: pickHeight(heights), ...meta });
          return;
        }
        // A playlist row turns into one row per video, in place.
        const videos = entries.map((entry): QueueItem => ({
          ...blankItem(crypto.randomUUID(), entry.url),
          phase: "ready",
          title: entry.title,
          thumbnail: entry.thumbnail,
          duration: entry.duration,
          author: entry.author,
          heights: PLAYLIST_HEIGHTS,
          height: preferredHeight(),
        }));
        setItems((all) => all.flatMap((i) => (i.id === id ? videos : [i])));
      } catch (e) {
        patch(id, { phase: "error", errorMsg: String(e) });
      }
    },
    [patch],
  );

  const download = useCallback(
    async ({ id, url, height, title }: QueueItem) => {
      patch(id, { phase: "downloading", progress: null });
      // A cancelled item already left "downloading"; its late result is ignored.
      const finish = (changes: Partial<QueueItem>) =>
        setItems((all) =>
          all.map((i) => (i.id === id && i.phase === "downloading" ? { ...i, ...changes } : i)),
        );
      try {
        const { filename, path } = await api.startDownload({ id, url, height, title, outDir: saveDir });
        finish({ phase: "done", filename, path });
      } catch (e) {
        finish({ phase: "error", errorMsg: String(e) });
      }
    },
    [patch, saveDir],
  );

  // Queue runner: fill free slots; stop once nothing is left or still being probed.
  useEffect(() => {
    if (!isRunning) return;
    // Items that finish probing while the queue runs join it.
    if (items.some((i) => i.phase === "ready")) {
      setItems((all) => all.map((i) => (i.phase === "ready" ? { ...i, phase: "queued" } : i)));
      return;
    }
    const active = items.filter((i) => i.phase === "downloading").length;
    const next = items.find((i) => i.phase === "queued");
    if (next && active < MAX_PARALLEL) download(next);
    else if (!next && !active && !items.some((i) => i.phase === "fetching")) setRunning(false);
  }, [isRunning, items, download]);

  const cancel = useCallback(() => {
    api.cancelDownloads().catch(console.error);
    setRunning(false);
    setItems((all) =>
      all.map((i) => {
        if (i.phase === "downloading") return { ...i, phase: "error", errorMsg: "err.cancelled" };
        if (i.phase === "queued") return { ...i, phase: "ready" };
        return i;
      }),
    );
  }, []);

  const selectHeight = useCallback(
    (id: string, height: number) => {
      localStorage.setItem(HEIGHT_KEY, String(height));
      patch(id, { height });
    },
    [patch],
  );

  const cancelOne = useCallback(
    (id: string) => {
      api.cancelDownload(id).catch(console.error);
      patch(id, { phase: "error", errorMsg: "err.cancelled" });
    },
    [patch],
  );

  const remove = useCallback((id: string) => {
    // Removing a row also stops its download (a no-op if it has none).
    api.cancelDownload(id).catch(console.error);
    setItems((all) => all.filter((i) => i.id !== id));
  }, []);

  /** Queues every link found in a piece of text; returns how many. */
  const addUrls = useCallback(
    (text: string) => {
      const urls = [...new Set(text.match(/https?:\/\/[^\s<>"]+/g) ?? [])];
      urls.forEach((url) => probe(crypto.randomUUID(), url));
      return urls.length;
    },
    [probe],
  );

  const clearDone = useCallback(() => setItems((all) => all.filter((i) => i.phase !== "done")), []);

  const changeSaveDir = useCallback(async () => {
    const dir = await api.selectDirectory();
    if (!dir) return;
    localStorage.setItem(DIR_KEY, dir);
    setSaveDir(dir);
  }, []);

  const start = useCallback(() => setRunning(true), []);

  return {
    items, isRunning, saveDir, setupStatus, signedIn,
    probe, addUrls, clearDone, selectHeight, remove, start, cancel, cancelOne, changeSaveDir,
  };
}

export type UseQueueReturn = ReturnType<typeof useQueue>;

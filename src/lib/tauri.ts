// Typed wrappers over the Rust commands (see src-tauri/src/commands.rs).

import { invoke } from "@tauri-apps/api/core";

export const isTauri = "__TAURI_INTERNALS__" in window;

export interface Meta {
  thumbnail: string | null;
  /** Seconds. */
  duration: number | null;
  author: string | null;
}

export interface VideoInfo extends Meta {
  title: string;
  /** Best first. Empty means only "best available" can be offered. */
  heights: number[];
  /** Non-empty when the URL is a playlist. */
  entries: (Meta & { url: string; title: string })[];
}

export interface Progress {
  id: string;
  percent: number;
  speed: string;
  eta: string;
}

export const setup = () => invoke<void>("setup");
export const youtubeSignedIn = () => invoke<boolean>("youtube_signed_in");
export const youtubeSignIn = (title: string) => invoke<void>("youtube_sign_in", { title });
export const youtubeSignOut = () => invoke<void>("youtube_sign_out");
export const fetchFormats = (id: string, url: string) => invoke<VideoInfo>("fetch_formats", { id, url });
export const startDownload = (args: {
  id: string;
  url: string;
  height: number | null;
  outDir: string;
  title: string;
}) => invoke<{ filename: string; path: string }>("start_download", args);
export const cancelDownload = (id: string) => invoke<void>("cancel_download", { id });
export const cancelDownloads = () => invoke<void>("cancel_downloads");
export const getDownloadsDir = () => invoke<string>("get_downloads_dir");
export const openDownload = (path: string, reveal: boolean) =>
  invoke<void>("open_download", { path, reveal });
export const openFolder = (path: string) => invoke<void>("open_folder", { path });
export const selectDirectory = () => invoke<string | null>("select_directory");

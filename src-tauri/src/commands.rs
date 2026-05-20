// All #[tauri::command] handlers exposed to the frontend.

use tauri::{AppHandle, State};

use crate::downloader::DownloadState;
use crate::extractor::VideoInfo;

/// Probe a URL and return available resolution info.
#[tauri::command]
pub async fn fetch_formats(app: AppHandle, url: String) -> Result<VideoInfo, String> {
    crate::extractor::fetch_formats(&app, &url)
        .await
        .map_err(|e| e.to_string())
}

/// Begin downloading the URL at the specified height.
/// The download runs in a background task; progress/complete/error come via events.
#[tauri::command]
pub async fn start_download(
    app: AppHandle,
    state: State<'_, DownloadState>,
    url: String,
    format_id: String,
    out_dir: String,
    title: String,
    ext: String,
) -> Result<(), String> {
    crate::downloader::start(app, state, url, format_id, out_dir, title, ext)
        .await
        .map_err(|e| e.to_string())
}

/// Kill the running yt-dlp process (if any).
#[tauri::command]
pub fn cancel_download(state: State<'_, DownloadState>) {
    crate::downloader::cancel(&state);
}

/// Return the system Downloads directory path.
#[tauri::command]
pub fn get_downloads_dir() -> Result<String, String> {
    dirs::download_dir()
        .map(|p| p.to_string_lossy().into_owned())
        .ok_or_else(|| "Could not resolve Downloads directory".into())
}

/// Open a native folder picker dialog to select a directory.
#[tauri::command]
pub fn select_directory() -> Result<Option<String>, String> {
    let dir = rfd::FileDialog::new()
        .pick_folder();
    Ok(dir.map(|p| p.to_string_lossy().into_owned()))
}

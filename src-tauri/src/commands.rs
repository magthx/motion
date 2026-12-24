//! All #[tauri::command] handlers exposed to the frontend.

use tauri::{AppHandle, Manager, State};

use crate::{
    deps,
    downloader::{self, Completed, DownloadState},
    extractor::{self, VideoInfo},
    session,
};

/// Download or update the tools at launch, before the user needs them.
#[tauri::command]
pub async fn setup(app: AppHandle) -> Result<(), String> {
    // Probes left over from the previous session.
    if let Ok(cache) = app.path().app_cache_dir() {
        let _ = std::fs::remove_dir_all(cache.join("info"));
    }
    deps::ensure(&app).await.map(|_| ())
}

#[tauri::command]
pub fn youtube_signed_in(app: AppHandle) -> bool {
    session::is_signed_in(&app)
}

/// `async` on purpose: these build a window, which deadlocks on the main thread.
#[tauri::command]
pub async fn youtube_sign_in(app: AppHandle, title: String) -> Result<(), String> {
    session::open(&app, &title)
}

#[tauri::command]
pub async fn youtube_sign_out(app: AppHandle) -> Result<(), String> {
    session::sign_out(&app)
}

#[tauri::command]
pub async fn fetch_formats(app: AppHandle, id: String, url: String) -> Result<VideoInfo, String> {
    extractor::fetch_formats(&app, &id, &url).await
}

/// Resolves when the download finishes; progress arrives as `download:progress` events.
#[tauri::command]
pub async fn start_download(
    app: AppHandle,
    id: String,
    url: String,
    height: Option<u32>,
    out_dir: String,
    title: String,
) -> Result<Completed, String> {
    downloader::start(app, id, url, height, out_dir, title).await
}

#[tauri::command]
pub fn cancel_download(state: State<'_, DownloadState>, id: String) {
    downloader::cancel(&state, &id);
}

#[tauri::command]
pub fn cancel_downloads(state: State<'_, DownloadState>) {
    downloader::cancel_all(&state);
}

#[tauri::command]
pub fn get_downloads_dir(app: AppHandle) -> Result<String, String> {
    app.path()
        .download_dir()
        .map(|p| p.to_string_lossy().into_owned())
        .map_err(|e| e.to_string())
}

/// Show a finished download in the file manager, or play it.
#[tauri::command]
pub fn open_download(path: String, reveal: bool) -> Result<(), String> {
    let path = std::path::PathBuf::from(path);
    // Only videos Motion produces, so this can never launch a program.
    if !path.is_file() || path.extension().is_none_or(|e| e != "mp4") {
        return Err("err.gone".into());
    }
    open_path(&path, reveal).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_folder(path: String) -> Result<(), String> {
    let path = std::path::PathBuf::from(path);
    if !path.is_dir() {
        return Err("err.folder".into());
    }
    open_path(&path, false).map_err(|e| e.to_string())
}

fn open_path(path: &std::path::Path, reveal: bool) -> std::io::Result<()> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let mut cmd = std::process::Command::new("explorer");
        // Explorer wants `/select,"path"` exactly, and only understands backslashes.
        let path = path.to_string_lossy().replace('/', "\\");
        let select = if reveal { "/select," } else { "" };
        cmd.raw_arg(format!("{select}\"{path}\"")).spawn()?;
    }
    #[cfg(target_os = "macos")]
    std::process::Command::new("open").args(reveal.then_some("-R")).arg(path).spawn()?;
    #[cfg(all(unix, not(target_os = "macos")))]
    std::process::Command::new("xdg-open")
        .arg(if reveal { path.parent().unwrap_or(path) } else { path })
        .spawn()?;
    Ok(())
}

#[tauri::command]
pub fn select_directory() -> Option<String> {
    rfd::FileDialog::new()
        .pick_folder()
        .map(|p| p.to_string_lossy().into_owned())
}

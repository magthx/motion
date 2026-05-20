// Spawns a yt-dlp download process, tails stdout for progress lines,
// emits Tauri events to the frontend, and supports cancellation.

use anyhow::{Context, Result};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};
use tauri_plugin_shell::{process::CommandEvent, ShellExt};

use crate::events::{CompletePayload, ErrorPayload, ProgressPayload};

/// Shared state: holds the running yt-dlp child so it can be killed.
#[derive(Default)]
pub struct DownloadState(pub Arc<Mutex<Option<tauri_plugin_shell::process::CommandChild>>>);

/// Resolve the directory containing bundled sidecar binaries.
/// In dev and release modes, sidecars are placed next to the app executable.
fn sidecar_dir() -> String {
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_string_lossy().into_owned()))
        .unwrap_or_default()
}

/// Build the yt-dlp format selector for a given height cap.
/// e.g. height=1080 → "bestvideo[height<=1080]+bestaudio/best[height<=1080]"
fn format_selector(height: u32) -> String {
    format!(
        "bestvideo[height<={h}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<={h}]+bestaudio/best[height<={h}]",
        h = height
    )
}

/// Parse a standard yt-dlp `[download] xx.x% of ...` progress line.
/// Returns a ProgressPayload if the line matches, otherwise None.
fn parse_progress(line: &str) -> Option<ProgressPayload> {
    // Example line:
    // [download]  45.2% of  50.00MiB at  3.00MiB/s ETA 00:09
    let line = line.trim();
    if !line.starts_with("[download]") {
        return None;
    }
    let rest = line.trim_start_matches("[download]").trim();

    // Must contain a '%'
    let pct_end = rest.find('%')?;
    let pct_str = rest[..pct_end].trim();
    let percent: f64 = pct_str.parse().ok()?;

    // After '%' we expect " of <total> at <speed> ETA <eta>"
    let after_pct = rest[pct_end + 1..].trim();

    // Parse total
    let of_pos = after_pct.find("of ")?;
    let after_of = after_pct[of_pos + 3..].trim();

    let at_pos = after_of.find(" at ")?;
    let total = after_of[..at_pos].trim().to_string();
    let after_at = after_of[at_pos + 4..].trim();

    // Parse speed and ETA
    let (speed, eta) = if let Some(eta_pos) = after_at.find(" ETA ") {
        let speed = after_at[..eta_pos].trim().to_string();
        let eta = after_at[eta_pos + 5..].trim().to_string();
        (speed, eta)
    } else {
        (after_at.to_string(), "?".to_string())
    };

    // Approximate downloaded from percent × total (we just show a string)
    let downloaded = if percent >= 100.0 {
        total.clone()
    } else {
        format!("{:.0}%", percent)
    };

    Some(ProgressPayload {
        percent,
        speed,
        eta,
        downloaded,
        total,
    })
}

pub async fn start(
    app: AppHandle,
    state: tauri::State<'_, DownloadState>,
    url: String,
    height: u32,
    out_dir: String,
) -> Result<()> {
    let ffmpeg_dir = sidecar_dir();
    let format = format_selector(height);

    // Output template: save in out_dir with the video title
    let output_template = format!("{}/%(title)s [%(height)sp].%(ext)s", out_dir);

    let (mut rx, child) = app
        .shell()
        .sidecar("yt-dlp")
        .context("yt-dlp sidecar not found")?
        .args([
            "-f",
            &format,
            "--merge-output-format",
            "mp4",
            "--ffmpeg-location",
            &ffmpeg_dir,
            "--newline",
            "--no-playlist",
            "--js-runtimes",
            "node",
            "-o",
            &output_template,
            &url,
        ])
        .spawn()
        .context("Failed to spawn yt-dlp")?;

    // Store child so cancel_download can kill it.
    {
        let mut guard = state.0.lock().unwrap();
        *guard = Some(child);
    }

    let app_clone = app.clone();
    let state_arc = state.0.clone();

    tokio::spawn(async move {
        let mut last_output_path: Option<String> = None;
        let mut error_lines: Vec<String> = Vec::new();

        while let Some(event) = rx.recv().await {
            match event {
                CommandEvent::Stdout(bytes) => {
                    let line = String::from_utf8_lossy(&bytes);
                    let line_trimmed = line.trim();
                    if !line_trimmed.is_empty() {
                        println!("[yt-dlp stdout] {}", line_trimmed);
                    }

                    // Capture the output path from yt-dlp's "[Merger] Merging …" or "[download] Destination: …" lines
                    if line_trimmed.contains("[Merger] Merging formats into") {
                        if let Some(path) = extract_path(line_trimmed, "[Merger] Merging formats into") {
                            last_output_path = Some(path);
                        }
                    } else if line_trimmed.starts_with("[download] Destination:") {
                        if let Some(path) = extract_path(line_trimmed, "[download] Destination:") {
                            last_output_path = Some(path);
                        }
                    }

                    if let Some(payload) = parse_progress(line_trimmed) {
                        app_clone.emit("download:progress", payload).ok();
                    }
                }
                CommandEvent::Stderr(bytes) => {
                    let line = String::from_utf8_lossy(&bytes);
                    let line_trimmed = line.trim();
                    if !line_trimmed.is_empty() {
                        eprintln!("[yt-dlp stderr] {}", line_trimmed);
                        error_lines.push(line_trimmed.to_string());
                    }
                }
                CommandEvent::Terminated(status) => {
                    // Clear stored child.
                    let mut guard = state_arc.lock().unwrap();
                    *guard = None;
                    drop(guard);

                    if status.code == Some(0) {
                        let path =
                            last_output_path.unwrap_or_else(|| "Unknown path".to_string());
                        let filename = std::path::Path::new(&path)
                            .file_name()
                            .and_then(|n| n.to_str())
                            .unwrap_or("video.mp4")
                            .to_string();

                        app_clone
                            .emit("download:complete", CompletePayload { path, filename })
                            .ok();
                    } else {
                        // Build a descriptive error message from stderr/stdout
                        let err_msg = if error_lines.is_empty() {
                            "Download was cancelled or failed.".to_string()
                        } else {
                            // Filter or truncate to keep it clean, or join last few lines
                            let len = error_lines.len();
                            let start = if len > 5 { len - 5 } else { 0 };
                            error_lines[start..].join("\n")
                        };

                        app_clone
                            .emit(
                                "download:error",
                                ErrorPayload {
                                    message: err_msg,
                                },
                            )
                            .ok();
                    }
                    break;
                }
                _ => {}
            }
        }
    });

    Ok(())
}

pub fn cancel(state: &DownloadState) {
    let mut guard = state.0.lock().unwrap();
    if let Some(child) = guard.take() {
        let _ = child.kill();
    }
}

/// Extract a quoted or unquoted path from an yt-dlp status line.
fn extract_path(line: &str, prefix: &str) -> Option<String> {
    let after = line.trim_start_matches(prefix).trim();
    // Strip surrounding quotes if any.
    let path = after.trim_matches('"');
    if path.is_empty() {
        None
    } else {
        Some(path.to_string())
    }
}

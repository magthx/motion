// Spawns a yt-dlp download process, tails stdout for progress lines,
// emits Tauri events to the frontend, and supports cancellation.
// Logging is throttled to reduce console spam in production.

use anyhow::{Context, Result};
use std::sync::{Arc, Mutex};
use std::time::Instant;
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

/// Minimum interval between progress event emissions (milliseconds).
const PROGRESS_THROTTLE_MS: u128 = 1500;

/// Minimum percentage change to force an immediate update regardless of time.
const PROGRESS_PERCENT_THRESHOLD: f64 = 5.0;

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

fn sanitize_filename(name: &str) -> String {
    name.chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            _ => c,
        })
        .collect()
}

fn get_unique_path(dir: &str, title: &str, ext: &str) -> std::path::PathBuf {
    let sanitized_title = sanitize_filename(title);
    let mut base_path = std::path::PathBuf::from(dir);
    base_path.push(format!("{}.{}", sanitized_title, ext));

    if !base_path.exists() {
        return base_path;
    }

    let mut counter = 2;
    loop {
        let mut path = std::path::PathBuf::from(dir);
        path.push(format!("{} ({}).{}", sanitized_title, counter, ext));
        if !path.exists() {
            return path;
        }
        counter += 1;
    }
}

/// Determines whether a progress event should be emitted based on
/// time elapsed and percentage delta since the last emission.
fn should_emit_progress(
    payload: &ProgressPayload,
    last_emitted_pct: f64,
    last_emitted_at: Instant,
) -> bool {
    // Always emit completion (100%).
    if payload.percent >= 100.0 {
        return true;
    }
    // Emit if percentage jumped significantly.
    let pct_delta = (payload.percent - last_emitted_pct).abs();
    if pct_delta >= PROGRESS_PERCENT_THRESHOLD {
        return true;
    }
    // Emit if enough time has elapsed.
    last_emitted_at.elapsed().as_millis() >= PROGRESS_THROTTLE_MS
}

pub async fn start(
    app: AppHandle,
    state: tauri::State<'_, DownloadState>,
    url: String,
    format_id: String,
    out_dir: String,
    title: String,
    ext: String,
) -> Result<()> {
    let ffmpeg_dir = sidecar_dir();

    let unique_path = get_unique_path(&out_dir, &title, &ext);
    let output_template = unique_path.to_string_lossy().to_string();

    let (mut rx, child) = app
        .shell()
        .sidecar("yt-dlp")
        .context("yt-dlp sidecar not found")?
        .args([
            "-f",
            &format_id,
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
    let output_template_clone = output_template.clone();

    tokio::spawn(async move {
        let mut last_output_path: Option<String> = None;
        let mut error_lines: Vec<String> = Vec::new();

        // Throttle state for progress events.
        let mut last_emitted_pct: f64 = -1.0;
        let mut last_emitted_at = Instant::now();
        // Throttle state for console logging (separate, can be more aggressive).
        let mut last_logged_at = Instant::now();

        while let Some(event) = rx.recv().await {
            match event {
                CommandEvent::Stdout(bytes) => {
                    let line = String::from_utf8_lossy(&bytes);
                    let line_trimmed = line.trim();
                    if line_trimmed.is_empty() {
                        continue;
                    }

                    // Capture the output path from yt-dlp status lines.
                    if line_trimmed.contains("[Merger] Merging formats into") {
                        if let Some(path) =
                            extract_path(line_trimmed, "[Merger] Merging formats into")
                        {
                            last_output_path = Some(path);
                        }
                    } else if line_trimmed.starts_with("[download] Destination:") {
                        if let Some(path) =
                            extract_path(line_trimmed, "[download] Destination:")
                        {
                            last_output_path = Some(path);
                        }
                    }

                    // Try to parse progress; throttle both events and console output.
                    if let Some(payload) = parse_progress(line_trimmed) {
                        if should_emit_progress(&payload, last_emitted_pct, last_emitted_at) {
                            // Log to console at most once per throttle interval.
                            if last_logged_at.elapsed().as_millis() >= PROGRESS_THROTTLE_MS {
                                println!(
                                    "[yt-dlp] {:.1}% | {} | speed {} | ETA {}",
                                    payload.percent, payload.total, payload.speed, payload.eta
                                );
                                last_logged_at = Instant::now();
                            }
                            last_emitted_pct = payload.percent;
                            last_emitted_at = Instant::now();
                            app_clone.emit("download:progress", payload).ok();
                        }
                    } else {
                        // Non-progress stdout: only log important state changes.
                        // Filter out noisy fragment/download lines, keep phase transitions.
                        let dominated_by_noise = line_trimmed.starts_with("[download] Downloading")
                            || line_trimmed.starts_with("[download]  ")
                            || line_trimmed.starts_with("[dashsegments]")
                            || line_trimmed.starts_with("[hlsnative]")
                            || line_trimmed.contains("fragment");
                        if !dominated_by_noise {
                            println!("[yt-dlp] {}", line_trimmed);
                        }
                    }
                }
                CommandEvent::Stderr(bytes) => {
                    let line = String::from_utf8_lossy(&bytes);
                    let line_trimmed = line.trim();
                    if !line_trimmed.is_empty() {
                        // Only store errors for final report; skip verbose warnings.
                        let is_warning = line_trimmed.starts_with("WARNING:");
                        if !is_warning {
                            error_lines.push(line_trimmed.to_string());
                        }
                        // Log errors sparingly — only actual errors, not warnings.
                        if line_trimmed.starts_with("ERROR:") {
                            eprintln!("[yt-dlp error] {}", line_trimmed);
                        }
                    }
                }
                CommandEvent::Terminated(status) => {
                    // Clear stored child.
                    let mut guard = state_arc.lock().unwrap();
                    *guard = None;
                    drop(guard);

                    if status.code == Some(0) {
                        let path =
                            last_output_path.unwrap_or_else(|| output_template_clone.clone());
                        let filename = std::path::Path::new(&path)
                            .file_name()
                            .and_then(|n| n.to_str())
                            .unwrap_or("video.mp4")
                            .to_string();

                        println!("[yt-dlp] Download complete: {}", filename);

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
                            let start = if len > 3 { len - 3 } else { 0 };
                            error_lines[start..].join("\n")
                        };

                        eprintln!("[yt-dlp] Failed (exit {:?}): {}", status.code, err_msg);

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

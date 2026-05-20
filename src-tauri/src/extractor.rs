// Runs yt-dlp to extract available video formats for a URL.
// Returns a list of normalised FormatOption objects that the frontend
// can render directly — no YouTube-specific assumptions.

use anyhow::{Context, Result};
use serde::Deserialize;
use std::collections::BTreeMap;
use tauri::AppHandle;
use tauri_plugin_shell::ShellExt;

// ── Raw yt-dlp JSON structs ──────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
struct YtFormat {
    format_id: Option<String>,
    height: Option<u64>,
    ext: Option<String>,
    vcodec: Option<String>,
    acodec: Option<String>,
    tbr: Option<f64>,
    abr: Option<f64>,
    filesize: Option<u64>,
    filesize_approx: Option<u64>,
    #[allow(dead_code)]
    format_note: Option<String>,
}

#[derive(Debug, Deserialize)]
struct YtInfo {
    title: Option<String>,
    formats: Option<Vec<YtFormat>>,
}

// ── Public output types ──────────────────────────────────────────────────────

/// A single downloadable quality option presented to the user.
#[derive(Debug, serde::Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FormatOption {
    /// The yt-dlp `-f` expression: a single format ID ("22") or a
    /// video+audio pair ("137+140").
    pub format_id: String,
    /// Human-readable label for the pill button: "1080p", "720p", "Best", …
    pub label: String,
    /// Secondary quality tag: "Full HD", "HD", "SD", …
    pub quality_note: String,
    pub height: Option<u32>,
    pub ext: String,
    pub has_video: bool,
    pub has_audio: bool,
    /// true when a single stream contains both audio and video.
    pub is_combined: bool,
    pub filesize_approx: Option<u64>,
}

/// Metadata returned to the frontend after probing a URL.
#[derive(Debug, serde::Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct VideoInfo {
    pub title: String,
    /// Best-quality-first list of downloadable format options.
    pub formats: Vec<FormatOption>,
}

// ── Helpers ──────────────────────────────────────────────────────────────────

fn has_video(f: &YtFormat) -> bool {
    matches!(f.vcodec.as_deref(), Some(v) if v != "none" && !v.is_empty())
}

fn has_audio(f: &YtFormat) -> bool {
    matches!(f.acodec.as_deref(), Some(a) if a != "none" && !a.is_empty())
}

fn quality_note(height: u32) -> &'static str {
    match height {
        h if h >= 2160 => "4K",
        h if h >= 1440 => "2K",
        h if h >= 1080 => "Full HD",
        h if h >= 720 => "HD",
        h if h >= 480 => "SD",
        _ => "Low",
    }
}

/// Build a curated list of format options from the raw yt-dlp format array.
///
/// Strategy:
/// 1. Classify formats into combined (video+audio), video-only, audio-only.
/// 2. Find the best audio-only format for pairing with video-only streams.
/// 3. Build a deduplicated map keyed by height:
///    - Prefer combined formats (simpler, no merge required).
///    - Fall back to video+audio pairs when no combined format exists.
///    - At each height, keep the highest-bitrate option.
/// 4. Sort by height descending, cap at 6 entries.
/// 5. If nothing was found, add a safe "best" fallback.
fn build_format_options(raw: Vec<YtFormat>) -> Vec<FormatOption> {
    let mut combined: Vec<&YtFormat> = Vec::new();
    let mut video_only: Vec<&YtFormat> = Vec::new();
    let mut audio_only: Vec<&YtFormat> = Vec::new();

    for f in &raw {
        // Skip formats without an ID (storyboards, manifests, etc.)
        if f.format_id.is_none() {
            continue;
        }
        let v = has_video(f);
        let a = has_audio(f);
        if v && a {
            combined.push(f);
        } else if v {
            video_only.push(f);
        } else if a {
            audio_only.push(f);
        }
    }

    // Best audio for pairing (highest abr, prefer m4a for mp4 compat).
    let best_audio = audio_only.iter().max_by(|a, b| {
        let abr_a = a.abr.unwrap_or(0.0);
        let abr_b = b.abr.unwrap_or(0.0);
        abr_a
            .partial_cmp(&abr_b)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    // height → (FormatOption, bitrate) — track bitrate so we can keep the best.
    let mut by_height: BTreeMap<u32, (FormatOption, f64)> = BTreeMap::new();

    // Pass 1: combined formats (preferred — no merge needed).
    for f in &combined {
        let Some(h) = f.height.map(|v| v as u32) else {
            continue;
        };
        if h == 0 {
            continue;
        }
        let tbr = f.tbr.unwrap_or(0.0);
        let fid = f.format_id.as_deref().unwrap_or("");

        let should_insert = match by_height.get(&h) {
            None => true,
            Some((_, existing_tbr)) => tbr > *existing_tbr,
        };

        if should_insert {
            let ext = f.ext.as_deref().unwrap_or("mp4").to_string();
            by_height.insert(
                h,
                (
                    FormatOption {
                        format_id: fid.to_string(),
                        label: format!("{}p", h),
                        quality_note: quality_note(h).to_string(),
                        height: Some(h),
                        ext,
                        has_video: true,
                        has_audio: true,
                        is_combined: true,
                        filesize_approx: f.filesize.or(f.filesize_approx),
                    },
                    tbr,
                ),
            );
        }
    }

    // Pass 2: video-only formats — fill heights not covered by combined.
    if let Some(audio) = best_audio {
        let audio_id = audio.format_id.as_deref().unwrap_or("");
        for f in &video_only {
            let Some(h) = f.height.map(|v| v as u32) else {
                continue;
            };
            if h == 0 {
                continue;
            }
            let tbr = f.tbr.unwrap_or(0.0);
            let fid = f.format_id.as_deref().unwrap_or("");

            let should_insert = match by_height.get(&h) {
                None => true,
                // Only replace if the existing entry is also NOT combined
                // (never replace a combined format with a pair).
                Some((existing, existing_tbr)) => !existing.is_combined && tbr > *existing_tbr,
            };

            if should_insert {
                let paired_id = format!("{}+{}", fid, audio_id);
                let ext = f.ext.as_deref().unwrap_or("mp4").to_string();
                by_height.insert(
                    h,
                    (
                        FormatOption {
                            format_id: paired_id,
                            label: format!("{}p", h),
                            quality_note: quality_note(h).to_string(),
                            height: Some(h),
                            ext,
                            has_video: true,
                            has_audio: true,
                            is_combined: false,
                            filesize_approx: f.filesize.or(f.filesize_approx),
                        },
                        tbr,
                    ),
                );
            }
        }
    }

    // Collect, sort by height descending, cap at 6.
    let mut options: Vec<FormatOption> = by_height.into_values().map(|(opt, _)| opt).collect();
    options.sort_by(|a, b| b.height.cmp(&a.height));
    options.truncate(6);

    // Fallback: if we found nothing, use yt-dlp's native "best" selector.
    if options.is_empty() {
        options.push(FormatOption {
            format_id: "bestvideo+bestaudio/best".to_string(),
            label: "Best".to_string(),
            quality_note: "Auto".to_string(),
            height: None,
            ext: "mp4".to_string(),
            has_video: true,
            has_audio: true,
            is_combined: true,
            filesize_approx: None,
        });
    }

    options
}

// ── Public API ───────────────────────────────────────────────────────────────

pub async fn fetch_formats(app: &AppHandle, url: &str) -> Result<VideoInfo> {
    let output = app
        .shell()
        .sidecar("yt-dlp")
        .context("yt-dlp sidecar not found")?
        .args([
            "--dump-single-json",
            "--no-playlist",
            "--quiet",
            "--js-runtimes",
            "node",
            url,
        ])
        .output()
        .await
        .context("Failed to run yt-dlp")?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        anyhow::bail!("yt-dlp failed: {}", stderr.trim());
    }

    let info: YtInfo =
        serde_json::from_slice(&output.stdout).context("Failed to parse yt-dlp JSON")?;

    let formats = build_format_options(info.formats.unwrap_or_default());

    Ok(VideoInfo {
        title: info.title.unwrap_or_else(|| "Unknown title".into()),
        formats,
    })
}

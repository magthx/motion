// Runs yt-dlp to extract available video formats for a URL.
// Returns the set of heights (1080 / 720 / 480) that are available.

use anyhow::{Context, Result};
use serde::Deserialize;
use tauri::AppHandle;
use tauri_plugin_shell::ShellExt;

#[derive(Debug, Deserialize)]
struct YtFormat {
    height: Option<u64>,
    vcodec: Option<String>,
    #[allow(dead_code)]
    acodec: Option<String>,
}

#[derive(Debug, Deserialize)]
struct YtInfo {
    title: Option<String>,
    formats: Option<Vec<YtFormat>>,
}

/// Metadata returned to the frontend after probing a URL.
#[derive(Debug, serde::Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct VideoInfo {
    pub title: String,
    /// Sorted descending: [1080, 720, 480] — only heights that exist in the source.
    pub available_heights: Vec<u32>,
}

const TARGET_HEIGHTS: [u32; 3] = [1080, 720, 480];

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

    let formats = info.formats.unwrap_or_default();

    // Collect heights that have a real video stream (vcodec != "none" and height is set).
    let source_heights: Vec<u32> = formats
        .iter()
        .filter_map(|f| {
            let h = f.height? as u32;
            let vc = f.vcodec.as_deref().unwrap_or("none");
            if vc != "none" {
                Some(h)
            } else {
                None
            }
        })
        .collect();

    // Keep only the target heights that have at least one matching format.
    let available_heights: Vec<u32> = TARGET_HEIGHTS
        .iter()
        .filter(|&&target| {
            // A target is "available" if there's a format whose height >= target
            // (yt-dlp will pick the best match at or below the cap).
            source_heights.iter().any(|&h| h >= target)
        })
        .copied()
        .collect();

    Ok(VideoInfo {
        title: info.title.unwrap_or_else(|| "Unknown title".into()),
        available_heights,
    })
}

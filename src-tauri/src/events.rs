// Event payload types shared between Rust modules and the frontend.

use serde::{Deserialize, Serialize};

/// Emitted while a download is in progress.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgressPayload {
    /// Download percentage 0–100.
    pub percent: f64,
    /// Human-readable speed string from yt-dlp (e.g. "3.20MiB/s").
    pub speed: String,
    /// Human-readable ETA string from yt-dlp (e.g. "00:12").
    pub eta: String,
    /// Human-readable downloaded size (e.g. "12.50MiB").
    pub downloaded: String,
    /// Human-readable total size (e.g. "50.00MiB").
    pub total: String,
}

/// Emitted when the download completes successfully.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompletePayload {
    /// Absolute path to the output file.
    pub path: String,
    /// File name only, for display.
    pub filename: String,
}

/// Emitted on any fatal error.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorPayload {
    pub message: String,
}

//! Probes a URL: a video's resolutions, or a playlist's entries. The probe JSON is
//! kept so the download does not have to analyse the page a second time.

use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::deps;

/// Longest playlist added to the queue ("Mix" lists never end).
const PLAYLIST_LIMIT: &str = "200";

#[derive(Deserialize)]
struct YtFormat {
    height: Option<u32>,
    vcodec: Option<String>,
}

#[derive(Deserialize)]
struct YtThumbnail {
    url: String,
}

#[derive(Deserialize)]
struct YtEntry {
    url: Option<String>,
    title: Option<String>,
    #[serde(flatten)]
    meta: YtMeta,
}

/// Shown next to the title; every field is optional on some site.
#[derive(Deserialize, Default)]
struct YtMeta {
    thumbnail: Option<String>,
    /// Playlist entries only list sizes, smallest first.
    #[serde(default)]
    thumbnails: Option<Vec<YtThumbnail>>,
    duration: Option<f64>,
    uploader: Option<String>,
    channel: Option<String>,
}

#[derive(Serialize)]
pub struct Meta {
    pub thumbnail: Option<String>,
    pub duration: Option<f64>,
    pub author: Option<String>,
}

impl From<YtMeta> for Meta {
    fn from(m: YtMeta) -> Self {
        Meta {
            thumbnail: m.thumbnail.or_else(|| m.thumbnails.and_then(|mut t| t.pop()).map(|t| t.url)),
            duration: m.duration,
            author: m.channel.or(m.uploader),
        }
    }
}

#[derive(Deserialize)]
struct YtInfo {
    #[serde(rename = "_type")]
    kind: Option<String>,
    title: Option<String>,
    #[serde(default)]
    formats: Vec<YtFormat>,
    #[serde(default)]
    entries: Vec<Option<YtEntry>>,
    #[serde(flatten)]
    meta: YtMeta,
}

#[derive(Serialize)]
pub struct Entry {
    pub url: String,
    pub title: String,
    #[serde(flatten)]
    pub meta: Meta,
}

#[derive(Serialize)]
pub struct VideoInfo {
    pub title: String,
    /// Available video heights, best first. Empty means "whatever is best".
    pub heights: Vec<u32>,
    /// Non-empty when the URL is a playlist.
    pub entries: Vec<Entry>,
    #[serde(flatten)]
    pub meta: Meta,
}

fn heights(formats: &[YtFormat]) -> Vec<u32> {
    let mut out: Vec<u32> = formats
        .iter()
        .filter(|f| f.vcodec.as_deref() != Some("none"))
        // Storyboard thumbnails are below 144p.
        .filter_map(|f| f.height.filter(|h| *h >= 144))
        .collect();
    out.sort_unstable_by(|a, b| b.cmp(a));
    out.dedup();
    out.truncate(6);
    out
}

fn parse(json: &[u8]) -> Result<VideoInfo, String> {
    let info: YtInfo = serde_json::from_slice(json).map_err(|e| e.to_string())?;
    let title = info.title.unwrap_or_default();
    let entries: Vec<Entry> = info
        .entries
        .into_iter()
        .flatten()
        .filter_map(|e| Some((e.url.filter(|u| u.starts_with("http"))?, e.title, e.meta)))
        .enumerate()
        .map(|(i, (url, name, meta))| Entry {
            url,
            meta: meta.into(),
            title: name.unwrap_or_else(|| format!("{title} {}", i + 1)),
        })
        .collect();
    if info.kind.as_deref() == Some("playlist") && entries.is_empty() {
        return Err("err.emptylist".into());
    }
    Ok(VideoInfo { heights: heights(&info.formats), title, entries, meta: info.meta.into() })
}

/// Where the probe of a queue item is kept. The id comes from the webview, so it
/// is checked before it becomes part of a path.
pub fn info_file(app: &AppHandle, id: &str) -> Result<PathBuf, String> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("Invalid id".into());
    }
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    Ok(dir.join("info").join(format!("{id}.json")))
}

pub async fn fetch_formats(app: &AppHandle, id: &str, url: &str) -> Result<VideoInfo, String> {
    let cache = info_file(app, id)?;
    let _ = std::fs::remove_file(&cache);
    let deps = deps::ensure(app).await?;
    let out = deps::ytdlp(&deps)
        .args(["--dump-single-json", "--flat-playlist", "--playlist-end", PLAYLIST_LIMIT])
        .args(["--quiet", "--", url])
        .output()
        .await
        .map_err(|e| e.to_string())?;

    if !out.status.success() {
        return Err(deps::explain(&String::from_utf8_lossy(&out.stderr)));
    }

    let info = parse(&out.stdout)?;
    if info.entries.is_empty() {
        // Best effort: without the file the download analyses the URL again.
        if let Some(dir) = cache.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(&cache, &out.stdout);
    }
    Ok(info)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_unique_video_heights_best_first() {
        let f = |height, vcodec: &str| YtFormat { height, vcodec: Some(vcodec.into()) };
        let formats = [
            f(Some(27), "none"),
            f(Some(360), "avc1"),
            f(Some(1080), "vp9"),
            f(Some(1080), "avc1"),
            f(None, "none"),
        ];
        assert_eq!(heights(&formats), [1080, 360]);
    }

    #[test]
    fn reads_playlist_entries() {
        let json = br#"{"_type":"playlist","title":"L","entries":[
            {"url":"https://a/1","title":"One"}, null, {"url":"https://a/2"}]}"#;
        let info = parse(json).unwrap();
        let got: Vec<_> = info.entries.iter().map(|e| (e.url.as_str(), e.title.as_str())).collect();
        assert_eq!(got, [("https://a/1", "One"), ("https://a/2", "L 2")]);
        assert!(parse(br#"{"_type":"playlist","entries":[]}"#).is_err());
    }
}

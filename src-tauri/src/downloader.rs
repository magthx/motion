//! Runs one yt-dlp process per queue item, reports progress and cancels one or all.

use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
    process::Stdio,
    sync::Mutex,
};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};

use crate::{deps, extractor};

#[derive(Default)]
struct Active {
    /// Requested but not started (waiting on setup). Cancelling removes the id.
    pending: HashSet<String>,
    /// id -> (process id, reserved output file)
    jobs: HashMap<String, (u32, PathBuf)>,
}

#[derive(Default)]
pub struct DownloadState(Mutex<Active>);

#[derive(Clone, Serialize)]
pub struct Progress {
    id: String,
    percent: f64,
    speed: String,
    eta: String,
}

#[derive(Serialize)]
pub struct Completed {
    filename: String,
    path: String,
}

const PROGRESS_TEMPLATE: &str = "download:PROGRESS|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s";

fn parse_progress(id: &str, line: &str) -> Option<Progress> {
    let mut parts = line.strip_prefix("PROGRESS|")?.split('|').map(str::trim);
    let percent = parts.next()?.strip_suffix('%')?.parse().ok()?;
    let known = |s: &str| if s.starts_with("Unknown") || s == "NA" { "" } else { s }.to_string();
    Some(Progress {
        id: id.to_string(),
        percent,
        speed: known(parts.next()?),
        eta: known(parts.next()?),
    })
}

fn sanitize_filename(name: &str) -> String {
    let clean: String = name
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => '_',
            c => c,
        })
        // Leaves room for the folder and suffixes under Windows' 260 character limit.
        .take(150)
        .collect();
    match clean.trim().trim_end_matches('.') {
        "" => "video".to_string(),
        s => s.to_string(),
    }
}

/// `Title.mp4`, or `Title (2).mp4` if it exists or another download has claimed it.
fn unique_path<'a>(dir: &Path, title: &str, taken: impl Iterator<Item = &'a PathBuf> + Clone) -> PathBuf {
    let base = sanitize_filename(title);
    (1u32..)
        .map(|n| match n {
            1 => dir.join(format!("{base}.mp4")),
            n => dir.join(format!("{base} ({n}).mp4")),
        })
        .find(|p| !p.exists() && !taken.clone().any(|t| t == p))
        .expect("unbounded counter")
}

fn format_selector(height: Option<u32>) -> String {
    match height {
        Some(h) => format!("bv*[height<={h}]+ba/b[height<={h}]/b"),
        None => "bv*+ba/b".to_string(),
    }
}

pub async fn start(
    app: AppHandle,
    id: String,
    url: String,
    height: Option<u32>,
    out_dir: String,
    title: String,
) -> Result<Completed, String> {
    let cache = extractor::info_file(&app, &id)?;
    let state = app.state::<DownloadState>();
    state.0.lock().unwrap().pending.insert(id.clone());
    let deps = deps::ensure(&app).await?;

    loop {
        let reuse_probe = cache.is_file();
        let (mut child, path) = {
            let mut active = state.0.lock().unwrap();
            if !active.pending.remove(&id) {
                return Err("Cancelled".into());
            }
            let path = unique_path(Path::new(&out_dir), &title, active.jobs.values().map(|j| &j.1));
            // `%` starts a field in yt-dlp's output template.
            let template = path.to_string_lossy().replace('%', "%%");

            let mut cmd = deps::ytdlp(&deps);
            cmd.args(["-f", &format_selector(height)])
                // Highest resolution first, then codecs that play everywhere.
                .args(["-S", "res,vcodec:h264,acodec:aac"])
                .args(["--merge-output-format", "mp4", "--remux-video", "mp4"])
                .args(["--concurrent-fragments", "4"])
                .args(["--newline", "--progress", "--progress-delta", "0.5"])
                .args(["--progress-template", PROGRESS_TEMPLATE])
                .args(["--print", "after_move:FILE|%(filepath)s"])
                .args(["-o", &template]);
            if reuse_probe {
                cmd.arg("--load-info-json").arg(&cache);
            } else {
                cmd.args(["--", &url]);
            }
            cmd.stdout(Stdio::piped()).stderr(Stdio::piped());
            #[cfg(unix)]
            cmd.process_group(0);

            let child = cmd.spawn().map_err(|e| format!("Failed to start yt-dlp: {e}"))?;
            let pid = child.id().ok_or("yt-dlp exited immediately")?;
            active.jobs.insert(id.clone(), (pid, path.clone()));
            (child, path)
        };

        let mut stderr = child.stderr.take().ok_or("no stderr")?;
        let errors = tokio::spawn(async move {
            let mut buf = Vec::new();
            let _ = stderr.read_to_end(&mut buf).await;
            String::from_utf8_lossy(&buf).into_owned()
        });

        let mut lines = BufReader::new(child.stdout.take().ok_or("no stdout")?).split(b'\n');
        let mut final_path = path;
        while let Ok(Some(bytes)) = lines.next_segment().await {
            let line = String::from_utf8_lossy(&bytes);
            let line = line.trim();
            if let Some(progress) = parse_progress(&id, line) {
                app.emit("download:progress", progress).ok();
            } else if let Some(file) = line.strip_prefix("FILE|") {
                final_path = PathBuf::from(file);
            }
        }

        let status = child.wait().await.map_err(|e| e.to_string())?;
        let errors = errors.await.unwrap_or_default();
        {
            let mut active = state.0.lock().unwrap();
            // Cancelling takes the job out, so its absence means "do not retry".
            let cancelled = active.jobs.remove(&id).is_none();
            if !status.success() && !cancelled && reuse_probe {
                // The links of the saved probe expire: analyse the page again, once.
                let _ = std::fs::remove_file(&cache);
                active.pending.insert(id.clone());
                continue;
            }
        }

        if status.success() {
            let _ = std::fs::remove_file(&cache);
            let filename = final_path.file_name().unwrap_or_default().to_string_lossy().into_owned();
            return Ok(Completed { filename, path: final_path.to_string_lossy().into_owned() });
        }
        return Err(deps::explain(&errors));
    }
}

/// Kills the process tree, including ffmpeg: on Windows yt-dlp.exe is a launcher,
/// and killing only it leaves the real download running.
fn kill_tree(pid: u32) {
    #[cfg(windows)]
    let mut cmd = {
        let mut c = deps::command("taskkill");
        c.args(["/T", "/F", "/PID", &pid.to_string()]);
        c
    };
    #[cfg(unix)]
    let mut cmd = {
        let mut c = deps::command("kill");
        c.args(["-TERM", "--", &format!("-{pid}")]);
        c
    };
    let _ = cmd.as_std_mut().status();
}

pub fn cancel(state: &DownloadState, id: &str) {
    let mut active = state.0.lock().unwrap();
    active.pending.remove(id);
    if let Some((pid, _)) = active.jobs.remove(id) {
        kill_tree(pid);
    }
}

pub fn cancel_all(state: &DownloadState) {
    let mut active = state.0.lock().unwrap();
    active.pending.clear();
    active.jobs.drain().for_each(|(_, (pid, _))| kill_tree(pid));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_progress_lines() {
        let p = parse_progress("a", "PROGRESS|  45.2%|   3.00MiB/s|00:09").unwrap();
        assert_eq!((p.percent, p.speed.as_str(), p.eta.as_str()), (45.2, "3.00MiB/s", "00:09"));
        let p = parse_progress("a", "PROGRESS|100.0%|Unknown B/s|NA").unwrap();
        assert_eq!((p.speed.as_str(), p.eta.as_str()), ("", ""));
        assert!(parse_progress("a", "[download] Destination: x").is_none());
    }

    #[test]
    fn filenames_are_safe_and_not_reused() {
        assert_eq!(sanitize_filename("a/b: c?."), "a_b_ c_");
        assert_eq!(sanitize_filename(" .. "), "video");
        let dir = Path::new("no-such-dir");
        let taken = [dir.join("t.mp4")];
        assert_eq!(unique_path(dir, "t", taken.iter()), dir.join("t (2).mp4"));
    }
}

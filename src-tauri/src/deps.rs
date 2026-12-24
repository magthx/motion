//! The user installs only Motion: yt-dlp, QuickJS and ffmpeg are fetched on first run.

use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager};
use tokio::{process::Command, sync::OnceCell};

use crate::session;

#[derive(Clone)]
pub struct Deps {
    pub ytdlp: PathBuf,
    pub qjs: PathBuf,
    /// `None` when the system already has ffmpeg on PATH.
    pub ffmpeg: Option<PathBuf>,
    /// Session from the in-app YouTube sign-in, if the user made one.
    cookies: Option<PathBuf>,
}

#[derive(Default)]
pub struct DepsState(OnceCell<Deps>);

#[cfg(windows)]
mod urls {
    // The unpacked build: the single .exe self-extracts on every run (2.0 s vs 0.75 s to start).
    pub const YTDLP: &str = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_win.zip";
    pub const QJS: &str = "https://github.com/quickjs-ng/quickjs/releases/latest/download/qjs-windows-x86_64.exe";
    // GitHub is far faster than gyan.dev. The .7z is a third of the size, but the
    // older `tar` of Windows 10 may not open it, hence the .zip fallback.
    pub const FFMPEG: &[&str] = &[
        "https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.7z",
        "https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip",
    ];
}
#[cfg(target_os = "macos")]
mod urls {
    pub const YTDLP: &str = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos";
    #[cfg(target_arch = "aarch64")]
    pub const QJS: &str = "https://github.com/quickjs-ng/quickjs/releases/latest/download/qjs-darwin-arm64";
    #[cfg(not(target_arch = "aarch64"))]
    pub const QJS: &str = "https://github.com/quickjs-ng/quickjs/releases/latest/download/qjs-darwin-x86_64";
    pub const FFMPEG: &[&str] = &["https://evermeet.cx/ffmpeg/getrelease/ffmpeg/zip"];
}
#[cfg(all(unix, not(target_os = "macos")))]
mod urls {
    pub const YTDLP: &str = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux";
    pub const QJS: &str = "https://github.com/quickjs-ng/quickjs/releases/latest/download/qjs-linux-x86_64";
    pub const FFMPEG: &[&str] = &["https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-amd64-static.tar.xz"];
}

/// A child process that never flashes a console window on Windows.
pub fn command(program: impl AsRef<std::ffi::OsStr>) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    cmd
}

/// Absolute paths on Windows, so a `tar` or `curl` earlier in PATH (Git, MSYS) is not used.
fn system_tool(name: &str) -> PathBuf {
    match std::env::var_os("SystemRoot") {
        Some(root) if cfg!(windows) => Path::new(&root).join("System32").join(format!("{name}.exe")),
        _ => PathBuf::from(name),
    }
}

async fn run(mut cmd: Command) -> Result<(), String> {
    let out = cmd.output().await.map_err(|e| e.to_string())?;
    if out.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

/// Download to a `.part` file and rename, so an interrupted download is never used.
async fn download(url: &str, dest: &Path) -> Result<(), String> {
    let part = dest.with_extension("part");
    let mut cmd = command(system_tool("curl"));
    cmd.args(["-fsSL", "--retry", "3", "--connect-timeout", "20"])
        // Give up on a stalled connection instead of waiting forever.
        .args(["--speed-limit", "1000", "--speed-time", "60", "-o"])
        .arg(&part)
        .arg(url);
    run(cmd).await.map_err(|e| format!("Could not download {url}: {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&part, std::fs::Permissions::from_mode(0o755))
            .map_err(|e| e.to_string())?;
    }
    std::fs::rename(&part, dest).map_err(|e| e.to_string())
}

fn find_file(dir: &Path, name: &str) -> Option<PathBuf> {
    std::fs::read_dir(dir).ok()?.flatten().find_map(|entry| {
        let path = entry.path();
        if path.is_dir() {
            find_file(&path, name)
        } else {
            (entry.file_name() == name).then_some(path)
        }
    })
}

/// bsdtar (Windows, macOS) reads 7z and zip; GNU tar reads the Linux .tar.xz.
async fn extract(archive: &Path, into: &Path) -> Result<(), String> {
    let mut cmd = command(system_tool("tar"));
    cmd.arg("-xf").arg(archive).arg("-C").arg(into);
    run(cmd).await.map_err(|e| format!("Could not extract {}: {e}", archive.display()))
}

/// Windows gets a folder (zip), other systems a single binary.
async fn download_ytdlp(dest: &Path) -> Result<(), String> {
    if !cfg!(windows) {
        return download(urls::YTDLP, dest).await;
    }
    let folder = dest.parent().ok_or("bad yt-dlp path")?;
    let tmp = folder.with_extension("tmp");
    let _ = std::fs::remove_dir_all(&tmp);
    std::fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
    let archive = tmp.with_extension("zip");
    download(urls::YTDLP, &archive).await?;
    extract(&archive, &tmp).await?;
    let _ = std::fs::remove_file(&archive);
    let _ = std::fs::remove_dir_all(folder);
    // Renaming the whole folder last: it is either complete or absent.
    std::fs::rename(&tmp, folder).map_err(|e| e.to_string())
}

/// True once a day, so most launches are ready immediately.
fn update_due(stamp: &Path) -> bool {
    let age = std::fs::metadata(stamp).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok());
    age.is_none_or(|age| age.as_secs() > 24 * 60 * 60)
}

async fn download_ffmpeg(dest: &Path) -> Result<(), String> {
    let tmp = dest.with_extension("tmp");
    let mut result = Err("no ffmpeg source".to_string());
    for url in urls::FFMPEG {
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
        result = fetch_ffmpeg(url, &tmp, dest).await;
        if result.is_ok() {
            break;
        }
    }
    let _ = std::fs::remove_dir_all(&tmp);
    result
}

async fn fetch_ffmpeg(url: &str, tmp: &Path, dest: &Path) -> Result<(), String> {
    let archive = tmp.join("ffmpeg.archive");
    download(url, &archive).await?;

    extract(&archive, tmp).await?;

    let name = dest.file_name().ok_or("bad ffmpeg path")?.to_string_lossy();
    let found = find_file(tmp, &name).ok_or("ffmpeg not found in archive")?;
    std::fs::rename(found, dest).map_err(|e| e.to_string())
}

async fn install(app: &AppHandle) -> Result<Deps, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("bin");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let exe = |name: &str| dir.join(format!("{name}{}", std::env::consts::EXE_SUFFIX));
    let status = |msg: &str| {
        app.emit("setup:status", msg).ok();
    };

    let ytdlp = if cfg!(windows) {
        dir.join("yt-dlp").join("yt-dlp.exe")
    } else {
        exe("yt-dlp")
    };
    let stamp = dir.join("update-check");
    if !ytdlp.exists() {
        status("setup.ytdlp");
        download_ytdlp(&ytdlp).await?;
        let _ = std::fs::write(&stamp, "");
    } else if update_due(&stamp) {
        // YouTube breaks old versions often. Best effort: offline keeps the current one.
        status("setup.update");
        let mut cmd = command(&ytdlp);
        cmd.args(["--ignore-config", "-U", "--socket-timeout", "5"]);
        if run(cmd).await.is_ok() {
            let _ = std::fs::write(&stamp, "");
        }
    }

    let qjs = exe("qjs");
    if !qjs.exists() {
        status("setup.qjs");
        download(urls::QJS, &qjs).await?;
    }

    let mut probe = command("ffmpeg");
    probe.arg("-version");
    let ffmpeg = if run(probe).await.is_ok() {
        None
    } else {
        let path = exe("ffmpeg");
        if !path.exists() {
            status("setup.ffmpeg");
            download_ffmpeg(&path).await?;
        }
        Some(path)
    };

    status("");
    Ok(Deps { ytdlp, qjs, ffmpeg, cookies: None })
}

/// Concurrent callers wait for the first one; a failure is retried by the next call.
pub async fn ensure(app: &AppHandle) -> Result<Deps, String> {
    app.state::<DepsState>()
        .0
        .get_or_try_init(|| install(app))
        .await
        .map(|tools| Deps {
            cookies: session::cookie_file(app).ok().filter(|f| f.is_file()),
            ..tools.clone()
        })
        .inspect_err(|e| {
            app.emit("setup:status", format!("setup.failed|{e}")).ok();
        })
}

/// yt-dlp with the flags every invocation needs.
pub fn ytdlp(deps: &Deps) -> Command {
    let mut cmd = command(&deps.ytdlp);
    let mut runtime = std::ffi::OsString::from("quickjs:");
    runtime.push(&deps.qjs);
    cmd.args(["--ignore-config", "--no-playlist", "--encoding", "utf-8", "--js-runtimes"])
        .arg(runtime);
    if let Some(ffmpeg) = &deps.ffmpeg {
        cmd.arg("--ffmpeg-location").arg(ffmpeg);
    }
    // ponytail: parallel downloads share one cookie file that yt-dlp rewrites on
    // exit; give each its own copy if sessions ever get corrupted.
    if let Some(cookies) = &deps.cookies {
        cmd.arg("--cookies").arg(cookies);
    }
    cmd
}

/// The last yt-dlp error, reworded when the user can do something about it.
pub fn explain(stderr: &str) -> String {
    let error = stderr.lines().rfind(|l| l.starts_with("ERROR:")).unwrap_or(stderr.trim());
    if error.contains("not a bot") {
        "err.bot".into()
    } else if error.is_empty() {
        "err.failed".into()
    } else {
        error.into()
    }
}

#[cfg(test)]
mod tests {
    use super::explain;

    #[test]
    fn explains_errors() {
        assert!(explain("WARNING: x\nERROR: [youtube] a: Sign in to confirm you're not a bot.").starts_with("err.bot"));
        assert_eq!(explain("ERROR: other"), "ERROR: other");
        assert_eq!(explain(""), "err.failed");
    }
}

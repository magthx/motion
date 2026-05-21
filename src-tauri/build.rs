use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

fn main() {
    let target_triple = env::var("TARGET").expect("TARGET env var not set by Cargo");
    let binaries_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap()).join("binaries");

    fs::create_dir_all(&binaries_dir).expect("Failed to create binaries directory");

    let is_windows = target_triple.contains("windows");
    let exe_suffix = if is_windows { ".exe" } else { "" };

    // ── yt-dlp ───────────────────────────────────────────────────────────
    let ytdlp_name = format!("yt-dlp-{}{}", target_triple, exe_suffix);
    let ytdlp_path = binaries_dir.join(&ytdlp_name);
    if !ytdlp_path.exists() {
        download_ytdlp(&ytdlp_path, &target_triple, is_windows);
    }

    // ── ffmpeg ───────────────────────────────────────────────────────────
    let ffmpeg_name = format!("ffmpeg-{}{}", target_triple, exe_suffix);
    let ffmpeg_path = binaries_dir.join(&ffmpeg_name);
    if !ffmpeg_path.exists() {
        download_ffmpeg(&ffmpeg_path, &target_triple, is_windows);
    }

    // Tell Cargo to rerun if the binaries disappear.
    println!("cargo:rerun-if-changed=binaries/");

    tauri_build::build()
}

/// Download yt-dlp for the given target.
fn download_ytdlp(dest: &Path, target_triple: &str, is_windows: bool) {
    // yt-dlp publishes platform-specific binaries on GitHub releases.
    let asset_name = if is_windows {
        "yt-dlp.exe".to_string()
    } else if target_triple.contains("darwin") {
        "yt-dlp_macos".to_string()
    } else {
        // Linux x86_64
        "yt-dlp_linux".to_string()
    };

    let url = format!(
        "https://github.com/yt-dlp/yt-dlp/releases/latest/download/{}",
        asset_name
    );

    println!("cargo:warning=Downloading yt-dlp from {}", url);
    download_file(&url, dest);
    set_executable(dest, is_windows);
}

/// Download a static ffmpeg build for the given target.
fn download_ffmpeg(dest: &Path, target_triple: &str, is_windows: bool) {
    let tmp_dir = dest.parent().unwrap().join("_ffmpeg_tmp");
    let _ = fs::remove_dir_all(&tmp_dir);
    fs::create_dir_all(&tmp_dir).expect("Failed to create temp dir for ffmpeg");

    if is_windows {
        // Download ffmpeg essentials build from gyan.dev (widely used, reliable).
        let zip_url =
            "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip";
        let zip_path = tmp_dir.join("ffmpeg.zip");

        println!("cargo:warning=Downloading ffmpeg from {}", zip_url);
        download_file(zip_url, &zip_path);

        // Extract using PowerShell (available on all modern Windows).
        let status = Command::new("powershell")
            .args([
                "-NoProfile",
                "-Command",
                &format!(
                    "Expand-Archive -Path '{}' -DestinationPath '{}' -Force",
                    zip_path.display(),
                    tmp_dir.display()
                ),
            ])
            .status()
            .expect("Failed to run PowerShell to extract ffmpeg");
        assert!(status.success(), "ffmpeg zip extraction failed");

        // Find ffmpeg.exe inside the extracted directory tree.
        let ffmpeg_exe = find_file_recursive(&tmp_dir, "ffmpeg.exe")
            .expect("Could not find ffmpeg.exe in extracted archive");
        fs::copy(&ffmpeg_exe, dest).expect("Failed to copy ffmpeg.exe to binaries dir");
    } else if target_triple.contains("darwin") {
        let url = "https://evermeet.cx/ffmpeg/getrelease/ffmpeg/zip";
        let zip_path = tmp_dir.join("ffmpeg.zip");
        println!("cargo:warning=Downloading ffmpeg from {}", url);
        download_file(url, &zip_path);

        let status = Command::new("unzip")
            .args(["-o", &zip_path.to_string_lossy(), "-d", &tmp_dir.to_string_lossy()])
            .status()
            .expect("Failed to unzip ffmpeg");
        assert!(status.success(), "ffmpeg unzip failed");

        let ffmpeg_bin = find_file_recursive(&tmp_dir, "ffmpeg")
            .expect("Could not find ffmpeg in extracted archive");
        fs::copy(&ffmpeg_bin, dest).expect("Failed to copy ffmpeg");
    } else {
        // Linux: download a static build from John Van Sickle's builds.
        let url =
            "https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-amd64-static.tar.xz";
        let tar_path = tmp_dir.join("ffmpeg.tar.xz");
        println!("cargo:warning=Downloading ffmpeg from {}", url);
        download_file(url, &tar_path);

        let status = Command::new("tar")
            .args(["xf", &tar_path.to_string_lossy(), "-C", &tmp_dir.to_string_lossy()])
            .status()
            .expect("Failed to extract ffmpeg");
        assert!(status.success(), "ffmpeg extraction failed");

        let ffmpeg_bin = find_file_recursive(&tmp_dir, "ffmpeg")
            .expect("Could not find ffmpeg in extracted archive");
        fs::copy(&ffmpeg_bin, dest).expect("Failed to copy ffmpeg");
    }

    set_executable(dest, is_windows);
    let _ = fs::remove_dir_all(&tmp_dir);
}

/// Download a file via curl (available on Windows 10+, macOS, Linux).
fn download_file(url: &str, dest: &Path) {
    let status = Command::new("curl")
        .args(["-L", "-f", "--retry", "3", "-o"])
        .arg(dest)
        .arg(url)
        .status()
        .unwrap_or_else(|e| panic!("Failed to run curl to download {}: {}", url, e));
    assert!(
        status.success(),
        "curl failed to download {} (exit code {:?})",
        url,
        status.code()
    );
}

/// Set +x on Unix-like systems.
fn set_executable(path: &Path, is_windows: bool) {
    if !is_windows {
        let _ = Command::new("chmod").arg("+x").arg(path).status();
    }
}

/// Recursively find a file by name in a directory.
fn find_file_recursive(dir: &Path, name: &str) -> Option<PathBuf> {
    if !dir.is_dir() {
        return None;
    }
    for entry in fs::read_dir(dir).ok()? {
        let entry = entry.ok()?;
        let path = entry.path();
        if path.is_dir() {
            if let Some(found) = find_file_recursive(&path, name) {
                return Some(found);
            }
        } else if path.file_name().and_then(|n| n.to_str()) == Some(name) {
            return Some(path);
        }
    }
    None
}

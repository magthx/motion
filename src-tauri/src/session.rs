//! YouTube sign-in inside Motion, so no particular browser has to be installed.
//! A separate WebView2 window (own profile, no access to Motion's commands) holds
//! the session; its YouTube and Google cookies are exported for yt-dlp.

use std::path::PathBuf;

use tauri::{webview::Cookie, AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

const LABEL: &str = "youtube";

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_local_data_dir().map_err(|e| e.to_string())
}

/// The cookie file yt-dlp reads, whether or not it exists yet.
pub fn cookie_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(data_dir(app)?.join("cookies.txt"))
}

pub fn is_signed_in(app: &AppHandle) -> bool {
    cookie_file(app)
        .ok()
        .and_then(|f| std::fs::read_to_string(f).ok())
        .is_some_and(|text| text.contains("\tLOGIN_INFO\t"))
}

fn wanted(domain: &str) -> bool {
    let domain = domain.trim_start_matches('.');
    ["youtube.com", "google.com"]
        .iter()
        .any(|d| domain == *d || domain.ends_with(&format!(".{d}")))
}

/// The Netscape format yt-dlp expects from `--cookies`.
fn netscape(cookies: &[Cookie<'_>]) -> String {
    let flag = |b: bool| if b { "TRUE" } else { "FALSE" };
    let mut out = String::from("# Netscape HTTP Cookie File\n");
    for c in cookies {
        // `domain()` drops the leading dot, so every cookie is written as a domain
        // cookie; otherwise yt-dlp would not send it to www.youtube.com.
        let Some(domain) = c.domain().filter(|d| wanted(d)) else {
            continue;
        };
        let prefix = if c.http_only() == Some(true) { "#HttpOnly_" } else { "" };
        let expires = c.expires_datetime().map_or(0, |t| t.unix_timestamp().max(0));
        out += &format!(
            "{prefix}.{}\tTRUE\t{}\t{}\t{expires}\t{}\t{}\n",
            domain.trim_start_matches('.'),
            c.path().unwrap_or("/"),
            flag(c.secure() == Some(true)),
            c.name(),
            c.value(),
        );
    }
    out
}

fn save(window: &WebviewWindow) -> Result<(), String> {
    let cookies = window.cookies().map_err(|e| e.to_string())?;
    let app = window.app_handle();
    std::fs::write(cookie_file(app)?, netscape(&cookies)).map_err(|e| e.to_string())?;
    app.emit("youtube:session", is_signed_in(app)).ok();
    Ok(())
}

fn build(app: &AppHandle, title: &str, visible: bool) -> Result<WebviewWindow, String> {
    let url = "https://www.youtube.com/".parse().map_err(|_| "bad url")?;
    WebviewWindowBuilder::new(app, LABEL, WebviewUrl::External(url))
        .title(title)
        .inner_size(1000.0, 700.0)
        .data_directory(data_dir(app)?.join("youtube-profile"))
        .visible(visible)
        .build()
        .map_err(|e| e.to_string())
}

/// Must run off the main thread: creating windows and reading cookies deadlock there.
pub fn open(app: &AppHandle, title: &str) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(LABEL) {
        return window.set_focus().map_err(|e| e.to_string());
    }
    let window = build(app, title, true)?;
    let closing = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let window = closing.clone();
            tauri::async_runtime::spawn_blocking(move || {
                if let Err(e) = save(&window) {
                    eprintln!("could not save the YouTube session: {e}");
                }
                let _ = window.destroy();
            });
        }
    });
    Ok(())
}

pub fn sign_out(app: &AppHandle) -> Result<(), String> {
    let window = match app.get_webview_window(LABEL) {
        Some(window) => window,
        None => build(app, "YouTube", false)?,
    };
    let cleared = window.clear_all_browsing_data().map_err(|e| e.to_string());
    let _ = window.destroy();
    let _ = std::fs::remove_file(cookie_file(app)?);
    app.emit("youtube:session", false).ok();
    cleared
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exports_only_youtube_and_google_cookies() {
        let cookie = |name: &'static str, domain: &'static str| {
            Cookie::build((name, "v")).domain(domain).path("/").secure(true).build()
        };
        let text = netscape(&[cookie("a", ".youtube.com"), cookie("b", "evilyoutube.com")]);
        assert!(text.contains(".youtube.com\tTRUE\t/\tTRUE\t0\ta\tv"));
        assert!(!text.contains("evil"));
    }
}

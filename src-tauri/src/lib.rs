mod commands;
mod deps;
mod downloader;
mod extractor;
mod session;

use tauri::{Manager, RunEvent};

pub fn run() {
    tauri::Builder::default()
        .manage(deps::DepsState::default())
        .manage(downloader::DownloadState::default())
        .invoke_handler(tauri::generate_handler![
            commands::setup,
            commands::youtube_signed_in,
            commands::youtube_sign_in,
            commands::youtube_sign_out,
            commands::fetch_formats,
            commands::start_download,
            commands::cancel_download,
            commands::cancel_downloads,
            commands::get_downloads_dir,
            commands::select_directory,
            commands::open_download,
            commands::open_folder,
        ])
        .on_window_event(|window, event| {
            // The app ends with its main window, even if the sign-in one is open.
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // Closing the window must not leave downloads running in the background.
            if let RunEvent::Exit = event {
                downloader::cancel_all(&app.state::<downloader::DownloadState>());
            }
        });
}

<div align="center">
  <img src="docs/logo.png" alt="Motion" width="96">
  <h1>Motion</h1>
  <p>Paste a link, pick a quality, download. A tiny video downloader that needs no setup.</p>
  <p>
    <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue">
    <img alt="Platform: Windows" src="https://img.shields.io/badge/platform-Windows-0078D4">
    <img alt="Built with Tauri" src="https://img.shields.io/badge/built%20with-Tauri%202-24C8DB">
    <img alt="Rust" src="https://img.shields.io/badge/Rust-000000?logo=rust">
  </p>
  <p><b>English</b> · <a href="README.es.md">Español</a> · <a href="README.zh.md">中文</a></p>
  <img src="docs/screenshot-en.png" alt="Motion" width="760">
</div>

### [⬇ Download Motion 0.2.0 for Windows](https://github.com/magthx/motion/releases/download/v0.2.0/Motion_0.2.0_x64-setup.exe)

About 1 MB · Windows 10/11 64-bit · [all releases](https://github.com/magthx/motion/releases/latest)

The installer is not code-signed: if SmartScreen warns you, choose **More info → Run anyway**.

## Features

- **~1 MB installer**, nothing else to install
- Videos and **playlists**, up to 4K
- Parallel downloads, per-video cancel
- **YouTube sign-in** inside the app when asked to prove you are not a bot
- English, Español, 中文 · light and dark mode

## Install

1. Run the installer (`Motion_x.y.z_x64-setup.exe`).
2. Open Motion.

There is nothing else to install or configure. On first run Motion downloads its tools (this needs internet and can take a few minutes); progress is shown at the bottom of the window.

## Use

The app speaks English, Spanish and Simplified Chinese. It follows the system language (English otherwise) and can be changed at the bottom.

1. Paste one or more links in the top field, press **Ctrl+V** anywhere in the window, or drag them onto it. A playlist link (`youtube.com/playlist?list=…`) queues every video (up to 200). A link to a video inside a playlist downloads only that video.
2. Pick a quality. Motion remembers your last choice.
3. Press **Download**. You can cancel one video or stop the whole queue. When done, **Play** or **Show in folder**.

Videos are saved as `.mp4` in your Downloads folder, or the one you pick with **Change**. Existing names get ` (2)`, ` (3)`, and so on.

## How it downloads

- Up to **2 videos at a time**.
- Each page is analyzed **once**; the download reuses that analysis.
- Fragmented streams (HLS/DASH) fetch **4 fragments in parallel**.
- The resolution you asked for comes first; at equal resolution, H.264 + AAC, which play almost everywhere.
- Cancelling or closing the app stops every download process.

## Tools

| Tool | Purpose | Approx. size |
|---|---|---|
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | Downloading | 24 MB download, 40 MB on disk |
| [QuickJS](https://github.com/quickjs-ng/quickjs) | Runs the JavaScript YouTube requires | 2 MB |
| [ffmpeg](https://github.com/GyanD/codexffmpeg) | Merges video and audio | 37 MB download, 100 MB or more on disk |

They are stored in the app data folder (`%LOCALAPPDATA%\com.motion.downloader\bin` on Windows). If `ffmpeg` is already on your PATH, that one is used. yt-dlp updates itself (checked once a day), because YouTube often breaks old versions.

## Troubleshooting

- **"YouTube is limiting this connection"**: YouTube wants to check you are not a bot, often after many downloads in a row. Wait a while or switch networks. If it persists, press **Sign in to YouTube**: YouTube opens inside Motion, you sign in and close that window. No browser is needed. The session stays on your computer (in the app data folder, unencrypted) and **Sign out** deletes it. Downloading with your account may get it restricted by Google, so prefer a secondary account.
- **First-run setup fails**: check your connection and press **Retry** on the video, or restart Motion.
- **A tool got corrupted**: delete the `bin` folder above and reopen Motion.

## Development

Requirements: [Node.js](https://nodejs.org) 20+, [pnpm](https://pnpm.io), [Rust](https://rustup.rs) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your system.

```sh
pnpm install
pnpm tauri dev      # app with hot reload
pnpm tauri build    # installers in src-tauri/target/release/bundle/
cd src-tauri && cargo test
```

On Windows, if the linker fails with `LNK1104: msvcrt.lib`, your Visual Studio install lacks the x64 libraries: add the *Desktop development with C++* component, or build from the *x64 Native Tools* prompt of a complete install.

Only tested on Windows. The macOS and Linux code exists but is unverified.

### Layout

```
src/                  interface (React API on Preact + Tailwind)
  hooks/useQueue.ts   download queue
  components/         video card and icons
  lib/i18n.ts         texts in the three languages
src-tauri/src/
  deps.rs             fetches yt-dlp, QuickJS and ffmpeg
  extractor.rs        reads qualities, playlists and thumbnails
  session.rs          YouTube sign-in
  downloader.rs       starts, tracks and cancels downloads
  commands.rs         bridge to the interface
```

## Responsible use

Only download content that is yours, freely licensed or that you have permission for, and respect each site's terms.

## License

[MIT](LICENSE). yt-dlp, QuickJS and ffmpeg are downloaded from their own projects and keep their own licenses.

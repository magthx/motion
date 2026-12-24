<div align="center">
  <img src="docs/logo.png" alt="Motion" width="96">
  <h1>Motion</h1>
  <p>粘贴链接，选择画质，开始下载。小巧、免配置的视频下载工具。</p>
  <p>
    <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue">
    <img alt="Platform: Windows" src="https://img.shields.io/badge/platform-Windows-0078D4">
    <img alt="Built with Tauri" src="https://img.shields.io/badge/built%20with-Tauri%202-24C8DB">
    <img alt="Rust" src="https://img.shields.io/badge/Rust-000000?logo=rust">
  </p>
  <p><a href="README.md">English</a> · <a href="README.es.md">Español</a> · <b>中文</b></p>
  <img src="docs/screenshot-zh.png" alt="Motion" width="760">
</div>

### [⬇ 下载 Windows 版 Motion 0.2.0](https://github.com/magthx/motion/releases/download/v0.2.0/Motion_0.2.0_x64-setup.exe)

约 1 MB · Windows 10/11 64 位 · [所有版本](https://github.com/magthx/motion/releases/latest)

安装包未做代码签名：如果 SmartScreen 弹出提示，请选择 **更多信息 → 仍要运行**。

## 功能特点

- **安装包约 1 MB**，无需安装其他软件
- 支持单个视频和**播放列表**，最高 4K
- 并行下载，可单独取消
- YouTube 要求验证时，可直接**在应用内登录**
- English、Español、中文 · 浅色与深色模式

## 安装

1. 运行安装程序（`Motion_x.y.z_x64-setup.exe`）。
2. 打开 Motion。

无需再安装或配置任何东西。首次运行时 Motion 会自动下载所需工具（需要联网，可能需要几分钟），进度显示在窗口底部。

> 中国大陆用户：访问 YouTube 需要 VPN；首次从 GitHub 下载工具可能较慢或失败。

## 使用

界面支持英语、西班牙语和简体中文，默认跟随系统语言（其他语言则显示英语），可在窗口底部切换。

1. 在顶部输入框粘贴一个或多个链接，或在窗口任意位置按 **Ctrl+V**，也可以直接拖入链接。播放列表链接（`youtube.com/playlist?list=…`）会将其中所有视频加入队列（最多 200 个）；列表中某个视频的链接只下载该视频。
2. 选择画质。Motion 会记住上次的选择。
3. 点击**下载**。可以单独取消某个视频，也可以停止整个队列。完成后可**播放**或**在文件夹中显示**。

视频以 `.mp4` 格式保存到“下载”文件夹，或您通过**更改**选择的文件夹。重名文件会自动添加 ` (2)`、` (3)` 等。

## 下载方式

- 最多**同时下载 2 个视频**。
- 每个页面只**解析一次**，下载时复用解析结果。
- 分片流（HLS/DASH）**并行下载 4 个分片**。
- 优先满足所选分辨率；分辨率相同时选择兼容性最好的 H.264 + AAC。
- 取消下载或关闭应用会终止所有下载进程。

## 所用工具

| 工具 | 用途 | 大小（约） |
|---|---|---|
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | 下载 | 下载 24 MB，占用磁盘 40 MB |
| [QuickJS](https://github.com/quickjs-ng/quickjs) | 执行 YouTube 要求的 JavaScript | 2 MB |
| [ffmpeg](https://github.com/GyanD/codexffmpeg) | 合并视频和音频 | 下载 37 MB，占用磁盘 100 MB 以上 |

它们保存在应用数据目录（Windows 上为 `%LOCALAPPDATA%\com.motion.downloader\bin`）。如果系统 PATH 中已有 `ffmpeg`，则直接使用。yt-dlp 会自动更新（每天检查一次），因为 YouTube 经常使旧版本失效。

## 常见问题

- **“YouTube 正在限制此网络连接”**：YouTube 要求确认您不是机器人，常见于连续大量下载之后。请稍等或更换网络。如果问题持续，请点击**登录 YouTube**：Motion 内会打开 YouTube 窗口，登录后关闭即可，无需任何浏览器。登录信息只保存在您的电脑上（应用数据目录，未加密），**退出**即可删除。使用账号下载可能导致 Google 限制该账号，建议使用备用账号。
- **首次准备失败**：检查网络后点击视频上的**重试**，或重启 Motion。
- **工具损坏**：删除上述 `bin` 文件夹后重新打开 Motion。

## 开发

环境要求：[Node.js](https://nodejs.org) 20 及以上、[pnpm](https://pnpm.io)、[Rust](https://rustup.rs) 以及对应系统的 [Tauri 依赖](https://tauri.app/start/prerequisites/)。

```sh
pnpm install
pnpm tauri dev      # 热重载开发
pnpm tauri build    # 安装包输出到 src-tauri/target/release/bundle/
cd src-tauri && cargo test
```

目前仅在 Windows 上测试过，macOS 和 Linux 代码尚未验证。

## 合理使用

请仅下载您本人拥有、采用自由许可或已获授权的内容，并遵守各网站的服务条款。

## 许可证

[MIT](LICENSE)。yt-dlp、QuickJS 和 ffmpeg 从各自项目下载，并遵循各自的许可证。

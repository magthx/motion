// UI texts. Rust sends short codes (status and errors) that are translated here.

const en = {
  urlLabel: "Video or playlist link",
  placeholder: "Paste a video or playlist link here",
  add: "Add",
  invalid: "That doesn't look like a link. It must start with http:// or https://",
  browser: "Open Motion as a desktop app (pnpm tauri dev); it can't download from a browser.",
  emptyTitle: "Download videos in three steps",
  emptyText: "Copy the link, paste it with Ctrl+V and press Download. You can also drag it onto this window.",
  openFolder: "Open folder",
  change: "Change",
  signIn: "Sign in to YouTube",
  signOut: "Sign out of YouTube",
  signHint: "Use it if YouTube asks you to confirm you're not a bot",
  signWindow: "YouTube: sign in, then close this window",
  ready: "Ready",
  summary: "{total} in list · {done} downloaded",
  clear: "Clear finished",
  stop: "Stop",
  download: "Download",
  language: "Language",
  remove: "Remove from list",
  analyzing: "Analyzing link…",
  quality: "Quality",
  best: "Best quality",
  queued: "Waiting",
  starting: "Starting…",
  processing: "Processing…",
  left: "{eta} left",
  cancel: "Cancel",
  done: "Done",
  play: "Play",
  reveal: "Show in folder",
  retry: "Retry",
  // codes sent by Rust
  "setup.update": "Checking for updates…",
  "setup.ytdlp": "First run: downloading yt-dlp (1/3)…",
  "setup.qjs": "First run: downloading QuickJS (2/3)…",
  "setup.ffmpeg": "First run: downloading ffmpeg, this can take a few minutes (3/3)…",
  "setup.failed": "Setup failed:",
  "err.bot": "YouTube is limiting this connection. Sign in to YouTube, switch networks or wait a while.",
  "err.failed": "The download was cancelled or failed.",
  "err.cancelled": "Cancelled.",
  "err.emptylist": "This list has no videos that can be downloaded.",
  "err.gone": "The file is no longer in that folder.",
  "err.folder": "The folder no longer exists.",
};

export type Key = keyof typeof en;

const es: typeof en = {
  urlLabel: "Enlace del video o lista",
  placeholder: "Pega aquí el enlace de un video o una lista",
  add: "Añadir",
  invalid: "Eso no parece un enlace. Debe empezar por http:// o https://",
  browser: "Abre Motion como aplicación (pnpm tauri dev); en el navegador no puede descargar.",
  emptyTitle: "Descarga videos en tres pasos",
  emptyText: "Copia el enlace, pégalo con Ctrl+V y pulsa Descargar. También puedes arrastrarlo a esta ventana.",
  openFolder: "Abrir carpeta",
  change: "Cambiar",
  signIn: "Iniciar sesión en YouTube",
  signOut: "Cerrar sesión de YouTube",
  signHint: "Úsalo si YouTube pide confirmar que no eres un bot",
  signWindow: "YouTube: inicia sesión y cierra esta ventana",
  ready: "Todo listo",
  summary: "{total} en la lista · {done} descargadas",
  clear: "Limpiar terminadas",
  stop: "Detener",
  download: "Descargar",
  language: "Idioma",
  remove: "Quitar de la lista",
  analyzing: "Analizando enlace…",
  quality: "Calidad",
  best: "Mejor calidad",
  queued: "En espera",
  starting: "Iniciando…",
  processing: "Procesando…",
  left: "faltan {eta}",
  cancel: "Cancelar",
  done: "Lista",
  play: "Reproducir",
  reveal: "Ver en carpeta",
  retry: "Reintentar",
  "setup.update": "Buscando actualizaciones…",
  "setup.ytdlp": "Primer uso: descargando yt-dlp (1/3)…",
  "setup.qjs": "Primer uso: descargando QuickJS (2/3)…",
  "setup.ffmpeg": "Primer uso: descargando ffmpeg, puede tardar unos minutos (3/3)…",
  "setup.failed": "Falló la preparación:",
  "err.bot": "YouTube está limitando esta conexión. Inicia sesión en YouTube, cambia de red o espera un rato.",
  "err.failed": "La descarga se canceló o falló.",
  "err.cancelled": "Cancelada.",
  "err.emptylist": "Esta lista no tiene videos que se puedan descargar.",
  "err.gone": "El archivo ya no está en esa carpeta.",
  "err.folder": "La carpeta ya no existe.",
};

const zh: typeof en = {
  urlLabel: "视频或播放列表链接",
  placeholder: "在此粘贴视频或播放列表链接",
  add: "添加",
  invalid: "这似乎不是链接，应以 http:// 或 https:// 开头",
  browser: "请以桌面应用方式打开 Motion（pnpm tauri dev），浏览器中无法下载。",
  emptyTitle: "三步下载视频",
  emptyText: "复制链接，按 Ctrl+V 粘贴，然后点击“下载”。也可以将链接拖到此窗口。",
  openFolder: "打开文件夹",
  change: "更改",
  signIn: "登录 YouTube",
  signOut: "退出 YouTube",
  signHint: "当 YouTube 要求确认您不是机器人时使用",
  signWindow: "YouTube：登录后关闭此窗口",
  ready: "准备就绪",
  summary: "列表中 {total} 个 · 已下载 {done} 个",
  clear: "清除已完成",
  stop: "停止",
  download: "下载",
  language: "语言",
  remove: "从列表中移除",
  analyzing: "正在解析链接…",
  quality: "画质",
  best: "最佳画质",
  queued: "等待中",
  starting: "正在开始…",
  processing: "正在处理…",
  left: "剩余 {eta}",
  cancel: "取消",
  done: "已完成",
  play: "播放",
  reveal: "在文件夹中显示",
  retry: "重试",
  "setup.update": "正在检查更新…",
  "setup.ytdlp": "首次使用：正在下载 yt-dlp（1/3）…",
  "setup.qjs": "首次使用：正在下载 QuickJS（2/3）…",
  "setup.ffmpeg": "首次使用：正在下载 ffmpeg，可能需要几分钟（3/3）…",
  "setup.failed": "准备失败：",
  "err.bot": "YouTube 正在限制此网络连接。请登录 YouTube、更换网络或稍后再试。",
  "err.failed": "下载已取消或失败。",
  "err.cancelled": "已取消。",
  "err.emptylist": "此列表中没有可下载的视频。",
  "err.gone": "该文件已不在此文件夹中。",
  "err.folder": "该文件夹已不存在。",
};

const dictionaries = { en, es, zh };
export type Lang = keyof typeof dictionaries;
export const languages: [Lang, string][] = [["en", "English"], ["es", "Español"], ["zh", "中文"]];

const LANG_KEY = "motion_language";

function detect(): Lang {
  const saved = localStorage.getItem(LANG_KEY) ?? navigator.language.slice(0, 2);
  return saved in dictionaries ? (saved as Lang) : "en";
}

export let lang: Lang = detect();
document.documentElement.lang = lang;

/** The caller re-renders the app afterwards. */
export function setLang(next: Lang) {
  lang = next;
  localStorage.setItem(LANG_KEY, next);
  document.documentElement.lang = next;
}

export function t(key: Key, values: Record<string, string | number> = {}) {
  return dictionaries[lang][key].replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
}

/** Translates a code from Rust; anything else (a raw yt-dlp error) is returned as is. */
export function translate(message: string) {
  const [code, ...detail] = message.split("|");
  return code in en ? [t(code as Key), ...detail].join(" ") : message;
}

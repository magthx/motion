import "./index.css";

import { QueueForm } from "./components/QueueForm";
import { useQueue } from "./hooks/useQueue";
import { isTauri } from "./lib/tauri";

export default function App() {
  const queue = useQueue();
  const {
    items,
    saveDir,
    isRunning,
    hasReadyItems,
    readyCount,
    doneCount,
    activeCount,
  } = queue;

  const hasItems = items.length > 0;

  // ── Footer status text ────────────────────────────────────────────────
  const footerStatus = (() => {
    if (!hasItems) return "Standby";
    if (isRunning)
      return activeCount > 0
        ? `Extracting ${activeCount} item${activeCount > 1 ? "s" : ""}…`
        : "Finishing up…";
    if (hasReadyItems) return "Ready to extract";
    if (doneCount > 0 && doneCount === items.length) return "All finished";
    if (items.some((i) => i.phase === "fetching")) return "Analyzing…";
    if (items.some((i) => i.phase === "error")) return "Errors detected";
    return "Standby";
  })();

  return (
    <div className="relative min-h-screen w-screen flex flex-col items-center justify-center p-6 overflow-hidden select-none bg-gradient-to-br from-zinc-50 via-slate-100 to-zinc-200">
      {/* ── Background Color Bubbles ── */}
      <div className="absolute top-[10%] left-[5%] w-96 h-96 bg-purple-300/10 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute top-[5%] right-[5%] w-[32rem] h-[32rem] bg-blue-300/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[10%] left-[30%] w-80 h-80 bg-amber-200/10 rounded-full blur-[90px] pointer-events-none" />

      {/* Browser Warning Banner */}
      {!isTauri && (
        <div className="absolute top-4 left-4 right-4 md:left-auto md:right-4 max-w-sm bg-white/92 backdrop-blur-2xl border border-rose-200/50 p-4 rounded-xl text-xs font-medium flex items-start gap-3.5 animate-fade-in z-50 shadow-lg">
          <div className="w-5.5 h-5.5 rounded-md flex items-center justify-center shrink-0 bg-rose-50 text-rose-500">
            <svg
              className="w-3.5 h-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          </div>
          <div className="flex flex-col gap-1 text-zinc-600">
            <span className="font-semibold text-zinc-800">
              Browser Mode Detected
            </span>
            <span className="leading-normal">
              Launch via <code>npm run tauri dev</code> to enable native video
              extraction.
            </span>
          </div>
        </div>
      )}

      {/* ── App Shell Card ── */}
      <div className="w-full max-w-xl bg-white/70 backdrop-blur-3xl border border-zinc-200/60 rounded-2xl flex flex-col relative transition-all duration-500 animate-scale-up shadow-[0_12px_40px_rgba(0,0,0,0.03),inset_0_1px_0_0_rgba(255,255,255,0.7)] max-h-[85vh]">
        {/* Simulated Native Header */}
        <header className="flex items-center justify-between px-7.5 py-5 border-b border-zinc-200/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-5 h-5 rounded-md flex items-center justify-center bg-gradient-to-b from-white to-zinc-50 border border-zinc-200/80 shadow-sm">
              <svg
                className="w-2.5 h-2.5 text-zinc-600"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <polygon points="5,3 19,12 5,21" />
              </svg>
            </div>
            <span className="font-semibold tracking-tight text-xs text-zinc-700">
              Motion
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-semibold tracking-widest text-zinc-400 uppercase">
              Queue v2.0
            </span>
          </div>
        </header>

        {/* Card Body — scrollable */}
        <div className="px-7 py-6 flex flex-col gap-5 overflow-y-auto flex-1 min-h-0">
          {/* Onboarding State */}
          {!hasItems && (
            <div className="text-center flex flex-col gap-2 animate-fade-in py-2">
              <h1 className="text-xl font-bold tracking-tight text-zinc-800">
                Media Extraction Utility
              </h1>
              <p className="text-xs text-zinc-500 max-w-sm mx-auto leading-relaxed">
                Paste one or more URLs below to extract media. Each will be
                analyzed independently and queued for download.
              </p>
            </div>
          )}

          {/* Save Directory Selector */}
          {!isRunning && (
            <div className="w-full flex items-center justify-between text-xs bg-white border border-zinc-200/80 rounded-xl px-4 py-3 gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.01)] animate-fade-in">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-6 h-6 rounded-lg flex items-center justify-center bg-zinc-50 border border-zinc-200 text-zinc-400 shrink-0">
                  <svg
                    className="w-3 h-3 text-zinc-500"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
                    />
                  </svg>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-[9px] font-semibold tracking-wider text-zinc-400 uppercase">
                    Save Location
                  </span>
                  <span
                    className="text-zinc-600 font-medium truncate text-[11px] mt-0.5"
                    title={saveDir}
                  >
                    {saveDir || "Resolving save directory…"}
                  </span>
                </div>
              </div>
              <button
                onClick={queue.changeSaveDir}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 transition-colors cursor-pointer shrink-0"
              >
                Change
              </button>
            </div>
          )}

          {/* Queue */}
          <QueueForm queue={queue} />

          {/* Start Queue button */}
          {hasReadyItems && !isRunning && (
            <button
              id="start-queue-btn"
              onClick={queue.startQueue}
              className="w-full py-3 rounded-xl text-xs font-semibold tracking-wider transition-all duration-200 cursor-pointer bg-zinc-900 hover:bg-zinc-800 text-white shadow-sm flex items-center justify-center gap-1.5 animate-fade-in active:scale-[0.98]"
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                />
              </svg>
              <span>
                Extract All{" "}
                <span className="opacity-60">({readyCount})</span>
              </span>
            </button>
          )}

          {/* Cancel Queue button */}
          {isRunning && (
            <button
              id="cancel-queue-btn"
              onClick={queue.cancelActive}
              className="w-full py-3 rounded-xl text-xs font-semibold tracking-wider transition-all duration-200 cursor-pointer border border-zinc-200 text-zinc-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50/50 bg-white shadow-sm flex items-center justify-center gap-1.5 animate-fade-in active:scale-[0.98]"
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
              <span>Abort Queue</span>
            </button>
          )}
        </div>

        {/* Card Footer */}
        <footer className="px-7.5 py-4 border-t border-zinc-200/60 shrink-0 flex items-center justify-between text-[9px] font-semibold text-zinc-400 tracking-wider uppercase">
          <span>
            {footerStatus}
            {doneCount > 0 &&
              !isRunning &&
              ` · ${doneCount} complete`}
          </span>
          <span className="flex items-center gap-1.5 text-zinc-400">
            <span
              className={`w-1 h-1 rounded-full ${
                isRunning
                  ? "bg-indigo-500 animate-pulse-soft"
                  : items.some((i) => i.phase === "error")
                    ? "bg-rose-500"
                    : "bg-emerald-500"
              }`}
            />
            {isRunning ? "Active" : "Online"}
          </span>
        </footer>
      </div>
    </div>
  );
}

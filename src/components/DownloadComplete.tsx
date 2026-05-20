import type { CompletePayload } from "../lib/tauri";

interface Props {
  result: CompletePayload;
  onReset: () => void;
}

export function DownloadComplete({ result, onReset }: Props) {
  return (
    <div className="w-full flex flex-col items-center gap-6 animate-fade-in select-none">
      
      {/* Quiet success icon badge */}
      <div className="relative">
        <div className="w-14 h-14 rounded-full flex items-center justify-center border border-emerald-200 bg-emerald-50/80 shadow-sm animate-scale-up">
          <svg
            className="w-6 h-6 text-emerald-600"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
      </div>

      {/* Success Title */}
      <div className="text-center flex flex-col gap-1">
        <h2 className="text-sm font-bold text-zinc-800">
          Extraction Finished
        </h2>
        <p className="text-xs text-zinc-500">
          Media payload has been compiled and saved to your Downloads.
        </p>
      </div>

      {/* Material File slot */}
      <div className="w-full p-5.5 rounded-xl border border-zinc-200/80 bg-white flex items-center gap-4 shadow-[0_1px_2px_rgba(0,0,0,0.01)]">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-zinc-50 border border-zinc-200 text-zinc-400 shrink-0">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-zinc-700 truncate" title={result.filename}>
            {result.filename}
          </p>
          <p className="text-[10px] text-zinc-400 font-medium truncate mt-0.5" title={result.path}>
            {result.path}
          </p>
        </div>
      </div>

      {/* Action Button */}
      <button
        id="download-another-btn"
        onClick={onReset}
        className="px-6 py-3.5 rounded-xl text-xs font-semibold tracking-wider transition-all duration-200 bg-zinc-900 hover:bg-zinc-800 text-white shadow-sm cursor-pointer active:scale-95 flex items-center gap-1.5"
      >
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
        </svg>
        <span>Extract Another</span>
      </button>
    </div>
  );
}

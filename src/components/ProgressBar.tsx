import type { ProgressPayload } from "../lib/tauri";

interface Props {
  progress: ProgressPayload | null;
  onCancel: () => void;
}

export function ProgressBar({ progress, onCancel }: Props) {
  const pct = progress?.percent ?? 0;
  const clamped = Math.min(100, Math.max(0, pct));

  // Determine label for current status
  const isConnecting = pct === 0 && !progress?.speed;

  return (
    <div className="w-full animate-fade-in flex flex-col gap-6 select-none">
      
      {/* Header labels */}
      <div className="flex items-end justify-between px-0.5">
        <div className="flex flex-col gap-1">
          <span className="text-[9px] font-semibold tracking-widest text-zinc-400 uppercase">
            {isConnecting ? "Analyzing streams" : "Extracting payload"}
          </span>
          <span className="text-xs font-semibold text-zinc-700">
            {isConnecting ? "Negotiating formats..." : `Processing media stream...`}
          </span>
        </div>
        <span className="text-xl font-bold tracking-tight text-zinc-850 tabular-nums font-mono">
          {clamped.toFixed(1)}<span className="text-xs text-zinc-400 font-medium">%</span>
        </span>
      </div>

      {/* Progress Track */}
      <div className="w-full h-2.5 rounded-full overflow-hidden bg-zinc-200/50 border border-zinc-200/60">
        <div
          className="h-full rounded-full transition-all duration-300 bg-gradient-to-r from-indigo-500 to-purple-500 relative animate-shimmer"
          style={{ width: `${clamped}%` }}
        />
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-3 gap-4 px-0.5 text-xs">
        {/* Speed */}
        <div className="flex flex-col gap-0.5">
          <span className="text-[9px] font-semibold tracking-wider text-zinc-400 uppercase">Speed</span>
          <span className="font-semibold text-zinc-650 font-mono tabular-nums">
            {progress?.speed && progress.speed !== "Unknown" ? progress.speed : "—"}
          </span>
        </div>

        {/* ETA */}
        <div className="flex flex-col gap-0.5">
          <span className="text-[9px] font-semibold tracking-wider text-zinc-400 uppercase">Time Remaining</span>
          <span className="font-semibold text-zinc-650 font-mono tabular-nums">
            {progress?.eta && progress.eta !== "?" && progress.eta !== "00:00" 
              ? progress.eta 
              : (isConnecting ? "—" : "Calculating...")}
          </span>
        </div>

        {/* Size Progress */}
        <div className="flex flex-col gap-0.5 items-end">
          <span className="text-[9px] font-semibold tracking-wider text-zinc-400 uppercase">Bytes Transfer</span>
          <span className="font-semibold text-zinc-650 font-mono tabular-nums">
            {progress?.total 
              ? `${progress.downloaded} / ${progress.total}` 
              : "Querying size..."}
          </span>
        </div>
      </div>

      {/* Cancel button */}
      <button
        id="cancel-btn"
        onClick={onCancel}
        className="mt-2 w-fit self-center px-6 py-2.5 rounded-xl text-xs font-semibold border border-zinc-200 text-zinc-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50/50 transition-all duration-200 cursor-pointer active:scale-95 bg-white shadow-sm"
      >
        Abort Extract
      </button>
    </div>
  );
}

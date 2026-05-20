interface Props {
  height: number;
  selected: boolean;
  available: boolean;
  onSelect: (h: number) => void;
}

const labels: Record<number, { badge: string; note: string }> = {
  1080: { badge: "1080p", note: "Full HD" },
  720:  { badge: "720p",  note: "HD" },
  480:  { badge: "480p",  note: "SD" },
};

export function FormatCard({ height, selected, available, onSelect }: Props) {
  const label = labels[height] ?? { badge: `${height}p`, note: "Video" };

  if (!available) {
    return (
      <div className="relative flex flex-col items-center justify-center gap-1.5 rounded-xl py-5.5 px-7 border border-zinc-200/40 bg-zinc-50/30 opacity-25 w-full select-none cursor-not-allowed">
        <span className="text-[15px] font-bold tracking-tight text-zinc-400">
          {label.badge}
        </span>
        <span className="text-[9px] font-semibold tracking-wider uppercase text-zinc-400">
          Unavailable
        </span>
      </div>
    );
  }

  return (
    <button
      id={`format-${height}`}
      onClick={() => onSelect(height)}
      className={`relative flex flex-col items-center justify-center gap-1.5 rounded-xl py-5.5 px-7 border transition-all duration-200 w-full select-none cursor-pointer group shadow-[0_1px_2px_rgba(0,0,0,0.01)] ${
        selected
          ? "border-indigo-500 bg-indigo-50/15 shadow-[0_4px_12px_rgba(99,102,241,0.04)]"
          : "border-zinc-200/80 bg-white hover:border-zinc-300 hover:bg-zinc-50/20"
      }`}
    >
      {/* Resolution label */}
      <span
        className={`text-[15px] font-bold tracking-tight transition-colors duration-200 ${
          selected ? "text-indigo-600" : "text-zinc-700"
        }`}
      >
        {label.badge}
      </span>

      {/* Quality tag */}
      <span
        className={`text-[9px] font-semibold tracking-wider uppercase transition-colors duration-200 ${
          selected ? "text-indigo-500/80" : "text-zinc-400"
        }`}
      >
        {label.note}
      </span>

      {/* Selected bottom line indicator */}
      {selected && (
        <span className="absolute bottom-1.5 w-4 h-0.5 rounded-full bg-indigo-500 animate-fade-in" />
      )}
    </button>
  );
}

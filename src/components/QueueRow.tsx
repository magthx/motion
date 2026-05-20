// QueueRow — a single stacked card in the download queue.
//
// Renders an input row plus an expandable state section that adapts
// to the item's current phase: fetching → ready → queued →
// downloading → done → error.

import { useCallback, useState, type Ref } from "react";
import type { QueueItem } from "../lib/types";
import type { ProgressPayload, FormatOption } from "../lib/tauri";

// ── Helpers ──────────────────────────────────────────────────────────────────

function isValidUrl(str: string): boolean {
  try {
    const url = new URL(str);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

// ── Inline sub-components ────────────────────────────────────────────────────

function MiniSpinner() {
  return (
    <div className="w-3.5 h-3.5 rounded-full border-2 border-zinc-300 border-t-indigo-500 animate-spin-slow shrink-0" />
  );
}

function FormatPills({
  formats,
  selected,
  isAutoSelected,
  onSelect,
  disabled,
}: {
  formats: FormatOption[];
  selected: FormatOption | null;
  isAutoSelected: boolean;
  onSelect: (f: FormatOption) => void;
  disabled?: boolean;
}) {
  if (formats.length <= 1) return null;

  return (
    <div className="flex items-center gap-1.5 flex-wrap mt-1">
      {formats.map((f) => {
        const active = f.formatId === selected?.formatId;
        return (
          <button
            key={f.formatId}
            type="button"
            onClick={() => !disabled && onSelect(f)}
            disabled={disabled}
            title={f.qualityNote}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all duration-150 select-none ${
              active
                ? "bg-indigo-500 text-white shadow-sm cursor-default"
                : "bg-zinc-100 text-zinc-500 hover:bg-zinc-200/80 hover:text-zinc-700 cursor-pointer"
            } ${disabled ? "opacity-50 !cursor-not-allowed" : ""}`}
          >
            {f.label}
            {active && isAutoSelected && <span className="opacity-70 ml-1 font-medium">(Auto)</span>}
          </button>
        );
      })}
    </div>
  );
}

function InlineProgress({ progress }: { progress: ProgressPayload | null }) {
  const pct = Math.min(100, Math.max(0, progress?.percent ?? 0));

  return (
    <div className="flex flex-col gap-2">
      <div className="w-full h-1.5 rounded-full overflow-hidden bg-zinc-200/60">
        <div
          className="h-full rounded-full transition-all duration-300 bg-gradient-to-r from-indigo-500 to-purple-500 animate-shimmer"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-[10px] text-zinc-500 font-medium tabular-nums">
        <span className="font-semibold text-zinc-700">
          {pct.toFixed(1)}%
        </span>
        <div className="flex items-center gap-3">
          {progress?.speed && progress.speed !== "Unknown" && (
            <span>{progress.speed}</span>
          )}
          {progress?.eta && progress.eta !== "?" && progress.eta !== "00:00" && (
            <span>ETA {progress.eta}</span>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Link icon SVG ────────────────────────────────────────────────────────────

function LinkIcon() {
  return (
    <svg
      className="shrink-0 w-3.5 h-3.5 text-zinc-400"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

interface QueueRowProps {
  inputRef?: Ref<HTMLInputElement>;
  inputValue: string;
  onInputChange: (value: string) => void;
  item: QueueItem | null;
  canRemove: boolean;
  onRemove: () => void;
  onProbe: (url: string) => void;
  onSelectFormat: (f: FormatOption) => void;
  onRetry: () => void;
  queueRunning?: boolean;
}

export function QueueRow({
  inputRef,
  inputValue,
  onInputChange,
  item,
  canRemove,
  onRemove,
  onProbe,
  onSelectFormat,
  onRetry,
  queueRunning,
}: QueueRowProps) {
  const [hovered, setHovered] = useState(false);

  const phase = item?.phase ?? null;
  const isInputLocked =
    phase !== null && phase !== "idle" && phase !== "error";
  const hasExpandedState = phase !== null && phase !== "idle";

  // ── Handlers ─────────────────────────────────────────────────────────

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const val = inputValue.trim();
        if (val && isValidUrl(val)) {
          onProbe(val);
        }
      }
    },
    [inputValue, onProbe],
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const text = e.clipboardData.getData("text").trim();
      if (text && isValidUrl(text)) {
        e.preventDefault();
        onInputChange(text);
        // Use setTimeout so the RHF state updates before probe fires.
        setTimeout(() => onProbe(text), 0);
      }
    },
    [onInputChange, onProbe],
  );

  const handleBlur = useCallback(() => {
    const val = inputValue.trim();
    if (val && isValidUrl(val) && !item) {
      onProbe(val);
    }
  }, [inputValue, item, onProbe]);

  // ── Done state — compact card ─────────────────────────────────────────

  if (phase === "done" && item?.result) {
    return (
      <div
        className="animate-fade-in w-full bg-white/70 border border-emerald-200/60 rounded-xl px-4 py-3 flex items-center gap-3 group transition-colors duration-200 hover:border-emerald-300/80"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <div className="w-5 h-5 rounded-full flex items-center justify-center bg-emerald-50 border border-emerald-200 shrink-0">
          <svg
            className="w-3 h-3 text-emerald-600"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <span
          className="text-[11px] font-semibold text-zinc-700 truncate flex-1"
          title={item.result.filename}
        >
          {item.result.filename}
        </span>
        {hovered && (
          <button
            type="button"
            onClick={onRemove}
            className="shrink-0 w-5 h-5 flex items-center justify-center rounded-full hover:bg-zinc-100 text-zinc-400 hover:text-zinc-600 transition-all cursor-pointer animate-fade-in"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              className="w-3 h-3"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>
    );
  }

  // ── Standard row ──────────────────────────────────────────────────────

  return (
    <div
      className={`animate-fade-in w-full bg-white/70 border rounded-xl transition-all duration-200 group ${
        phase === "error"
          ? "border-rose-200/60 hover:border-rose-300/80"
          : phase === "downloading"
            ? "border-indigo-200/60"
            : "border-zinc-200/60 hover:border-zinc-300/80"
      }`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Input Row */}
      <div className="flex items-center gap-3 px-4 py-3">
        {/* Status icon */}
        {phase === "fetching" ? (
          <MiniSpinner />
        ) : phase === "downloading" ? (
          <div className="w-3.5 h-3.5 rounded-full bg-indigo-500 animate-pulse-soft shrink-0" />
        ) : phase === "error" ? (
          <svg
            className="w-3.5 h-3.5 text-rose-500 shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        ) : (
          <LinkIcon />
        )}

        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onBlur={handleBlur}
          disabled={isInputLocked}
          placeholder="Paste URL here..."
          autoComplete="off"
          spellCheck={false}
          className="flex-1 bg-transparent outline-none text-[12px] text-zinc-800 placeholder:text-zinc-400 disabled:text-zinc-500 disabled:cursor-not-allowed transition-all min-w-0"
        />

        {/* Remove button */}
        {canRemove && hovered && (
          <button
            type="button"
            onClick={onRemove}
            className="shrink-0 w-5 h-5 flex items-center justify-center rounded-full hover:bg-zinc-100 text-zinc-400 hover:text-zinc-600 transition-all cursor-pointer animate-fade-in"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              className="w-3 h-3"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>

      {/* ── Expanded state ───────────────────────────────────────────── */}
      {hasExpandedState && (
        <div className="px-4 pb-3 animate-fade-in">
          <div className="border-t border-zinc-100 pt-2.5 flex flex-col gap-2">
            {/* Fetching */}
            {phase === "fetching" && (
              <span className="text-[10px] font-medium text-zinc-400 animate-pulse-soft">
                Analyzing media source…
              </span>
            )}

            {/* Ready */}
            {phase === "ready" && item && (
              <>
                <p
                  className="text-[11px] font-semibold text-zinc-700 line-clamp-1"
                  title={item.title ?? ""}
                >
                  {item.title}
                </p>
                <FormatPills
                  formats={item.formats}
                  selected={item.selectedFormat}
                  isAutoSelected={item.isAutoSelected}
                  onSelect={onSelectFormat}
                  disabled={queueRunning}
                />
              </>
            )}

            {/* Queued */}
            {phase === "queued" && item && (
              <div className="flex items-center justify-between">
                <p
                  className="text-[11px] font-semibold text-zinc-700 line-clamp-1 flex-1 mr-3"
                  title={item.title ?? ""}
                >
                  {item.title}
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-semibold text-zinc-400">
                    {item.selectedFormat?.label ?? "Unknown"}
                  </span>
                  <span className="text-[9px] font-semibold text-amber-600 bg-amber-50 border border-amber-200/60 px-1.5 py-0.5 rounded-md">
                    Queued
                  </span>
                </div>
              </div>
            )}

            {/* Downloading */}
            {phase === "downloading" && item && (
              <>
                <div className="flex items-center justify-between">
                  <p
                    className="text-[11px] font-semibold text-zinc-700 line-clamp-1 flex-1 mr-3"
                    title={item.title ?? ""}
                  >
                    {item.title}
                  </p>
                  <span className="text-[10px] font-semibold text-indigo-500 shrink-0">
                    {item.selectedFormat?.label ?? "Unknown"}
                  </span>
                </div>
                <InlineProgress progress={item.progress} />
              </>
            )}

            {/* Error */}
            {phase === "error" && item && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-rose-600 font-medium flex-1 line-clamp-1">
                  {item.errorMsg}
                </span>
                <button
                  type="button"
                  onClick={onRetry}
                  className="text-[10px] font-semibold text-indigo-600 hover:text-indigo-700 transition-colors cursor-pointer shrink-0"
                >
                  Retry
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import { type KeyboardEvent, useCallback, useRef, useState } from "react";

interface Props {
  onSubmit: (url: string) => void;
  disabled?: boolean;
}

export function UrlInput({ onSubmit, disabled }: Props) {
  const [val, setVal] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = useCallback(() => {
    const trimmed = val.trim();
    if (trimmed) onSubmit(trimmed);
  }, [val, onSubmit]);

  const handleKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Enter") handleSubmit();
    },
    [handleSubmit],
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const text = e.clipboardData.getData("text").trim();
      if (text) {
        setVal(text);
        // Auto-submit on paste after a tick so state updates first.
        setTimeout(() => onSubmit(text), 0);
        e.preventDefault();
      }
    },
    [onSubmit],
  );

  const clear = useCallback(() => {
    setVal("");
    inputRef.current?.focus();
  }, []);

  return (
    <div className="relative w-full">
      {/* Main Bar (pure Tailwind focus-within highlights) */}
      <div
        className={`relative flex items-center bg-white border rounded-xl px-5 py-3 gap-3.5 transition-all duration-200 ${
          disabled 
            ? "border-zinc-200/50 opacity-60" 
            : "border-zinc-200/80 focus-within:border-indigo-500/80 focus-within:ring-4 focus-within:ring-indigo-500/5"
        }`}
      >
        {/* Link icon */}
        <svg
          className="shrink-0 w-4 h-4 text-zinc-400 transition-colors duration-200"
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

        <input
          ref={inputRef}
          id="url-input"
          type="text"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={handleKey}
          onPaste={handlePaste}
          placeholder="Paste URL here..."
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
          className="flex-1 bg-transparent outline-none text-[13px] text-zinc-800 placeholder:text-zinc-400 transition-all duration-200"
        />

        {/* Clear Button */}
        {val && (
          <button
            id="clear-url-btn"
            onClick={clear}
            className="shrink-0 w-6 h-6 flex items-center justify-center rounded-full hover:bg-zinc-100 text-zinc-400 hover:text-zinc-600 transition-all duration-150 cursor-pointer active:scale-90"
            title="Clear input"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="w-3.5 h-3.5">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}

        {/* Action Button */}
        <button
          id="fetch-btn"
          onClick={handleSubmit}
          disabled={disabled || !val.trim()}
          className="shrink-0 px-5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 disabled:opacity-20 disabled:cursor-not-allowed cursor-pointer bg-zinc-900 hover:bg-zinc-800 text-white active:scale-95 flex items-center gap-1.5 shadow-sm"
        >
          <span>Fetch</span>
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
}

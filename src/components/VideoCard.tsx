// One queued video: what it is, its quality, and the actions its phase allows.

import { t, translate } from "../lib/i18n";
import { openDownload } from "../lib/tauri";
import type { QueueItem } from "../lib/types";
import type { UseQueueReturn } from "../hooks/useQueue";
import { Icon } from "./Icon";

const quality = (height: number | null) => (height ? `${height}p` : t("best"));

function clock(seconds: number) {
  const s = Math.round(seconds);
  const parts = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60];
  if (!parts[0]) parts.shift();
  return parts.map((n, i) => (i ? String(n).padStart(2, "0") : n)).join(":");
}

export function VideoCard({ item, queue }: { item: QueueItem; queue: UseQueueReturn }) {
  const { id, phase, progress } = item;
  const percent = progress?.percent ?? 0;
  const open = (reveal: boolean) =>
    openDownload(item.path, reveal).catch((e) => alert(translate(String(e))));

  return (
    <li className="card flex gap-3 p-3">
      <div className="relative w-28 aspect-video shrink-0 self-start overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800 grid place-items-center">
        <Icon name={phase === "error" ? "alert" : "video"} className="size-5 text-zinc-400" />
        {item.thumbnail && (
          <img
            src={item.thumbnail}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 size-full object-cover"
            onError={(e) => (e.currentTarget.style.display = "none")}
          />
        )}
        {!!item.duration && (
          <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 text-[11px] font-medium text-white tabular-nums">
            {clock(item.duration)}
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1 flex flex-col gap-1.5">
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 text-sm font-semibold leading-snug line-clamp-2 break-words" title={item.title || item.url}>
            {item.title || item.url}
          </p>
          <button className="icon-btn -mt-1 -mr-1" onClick={() => queue.remove(id)} title={t("remove")} aria-label={t("remove")}>
            <Icon name="close" />
          </button>
        </div>

        {item.author && <p className="muted truncate">{item.author}</p>}

        {phase === "fetching" && <p className="muted animate-pulse">{t("analyzing")}</p>}

        {phase === "ready" && item.heights.length > 0 && (
          <label className="flex items-center gap-2 muted">
            {t("quality")}
            <select
              className="field py-1 text-xs"
              value={item.height ?? ""}
              onChange={(e) => queue.selectHeight(id, Number(e.currentTarget.value))}
            >
              {item.height === null && <option value="">{t("best")}</option>}
              {/* A remembered height the video lacks still shows as selected. */}
              {[...new Set([...item.heights, ...(item.height ? [item.height] : [])])]
                .sort((a, b) => b - a)
                .map((h) => (
                  <option key={h} value={h}>{quality(h)}</option>
                ))}
            </select>
          </label>
        )}

        {phase === "queued" && <p className="muted">{t("queued")} · {quality(item.height)}</p>}

        {phase === "downloading" && (
          <>
            <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700" role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-indigo-500 transition-[width] duration-300" style={{ width: `${percent}%` }} />
            </div>
            <div className="flex items-center gap-3 muted tabular-nums">
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                {!progress ? t("starting") : percent >= 100 ? t("processing") : `${percent.toFixed(0)}%`}
              </span>
              {percent < 100 && progress?.speed && <span>{progress.speed}</span>}
              {percent < 100 && progress?.eta && <span>{t("left", { eta: progress.eta })}</span>}
              <button className="link ml-auto" onClick={() => queue.cancelOne(id)}>{t("cancel")}</button>
            </div>
          </>
        )}

        {phase === "done" && (
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
              <Icon name="check" /> {t("done")}
            </span>
            <button className="link" onClick={() => open(false)}>{t("play")}</button>
            <button className="link" onClick={() => open(true)}>{t("reveal")}</button>
          </div>
        )}

        {phase === "error" && (
          <div className="flex items-start gap-3 text-xs">
            <p className="min-w-0 flex-1 text-rose-600 dark:text-rose-400 line-clamp-3 break-words select-text" title={translate(item.errorMsg)}>
              {translate(item.errorMsg)}
            </p>
            <button className="link shrink-0" onClick={() => queue.probe(id, item.url)}>{t("retry")}</button>
          </div>
        )}
      </div>
    </li>
  );
}

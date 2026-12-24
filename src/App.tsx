import { useEffect, useState } from "react";
import { Icon } from "./components/Icon";
import { VideoCard } from "./components/VideoCard";
import { useQueue } from "./hooks/useQueue";
import { lang, languages, setLang, t, translate, type Lang } from "./lib/i18n";
import { isTauri, openFolder, youtubeSignIn, youtubeSignOut } from "./lib/tauri";

export default function App() {
  const queue = useQueue();
  const { items, saveDir, setupStatus, isRunning, addUrls } = queue;
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [, setLanguage] = useState(lang);

  const count = (...phases: string[]) => items.filter((i) => phases.includes(i.phase)).length;
  const ready = count("ready");
  const pending = count("queued", "downloading");
  const done = count("done");

  const submit = (text: string) => {
    const added = addUrls(text);
    setInvalid(!added && !!text.trim());
    if (added) setDraft("");
  };

  // Ctrl+V or dropping a link anywhere in the window adds it.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      addUrls(e.clipboardData?.getData("text") ?? "");
    };
    const onDragOver = (e: DragEvent) => e.preventDefault();
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      addUrls(e.dataTransfer?.getData("text") ?? "");
    };
    window.addEventListener("paste", onPaste);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [addUrls]);

  return (
    <div className="h-screen flex flex-col">
      <header className="shrink-0 border-b border-zinc-200 dark:border-zinc-800 p-4">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit(draft);
          }}
        >
          <input
            autoFocus
            className="field flex-1 py-2.5 text-sm"
            aria-label={t("urlLabel")}
            placeholder={t("placeholder")}
            value={draft}
            onChange={(e) => {
              setDraft(e.currentTarget.value);
              setInvalid(false);
            }}
            onPaste={(e) => {
              const text = e.clipboardData?.getData("text") ?? "";
              if (addUrls(text)) {
                e.preventDefault();
                setDraft("");
              }
            }}
          />
          <button className="primary" type="submit" disabled={!draft.trim()}>{t("add")}</button>
        </form>
        {invalid && <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{t("invalid")}</p>}
        {!isTauri && <p className="mt-2 text-xs text-rose-600">{t("browser")}</p>}
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4">
        {items.length ? (
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <VideoCard key={item.id} item={item} queue={queue} />
            ))}
          </ul>
        ) : (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-center">
            <Icon name="download" className="size-10 text-indigo-500" />
            <h1 className="text-base font-semibold">{t("emptyTitle")}</h1>
            <p className="muted max-w-xs leading-relaxed">
              {t("emptyText")}
            </p>
          </div>
        )}
      </main>

      <footer className="shrink-0 border-t border-zinc-200 dark:border-zinc-800 p-4 flex flex-col gap-3">
        <div className="flex items-center gap-4 muted">
          <Icon name="folder" />
          <button className="min-w-0 truncate hover:underline cursor-pointer" title={t("openFolder")} onClick={() => openFolder(saveDir).catch((e) => alert(translate(String(e))))}>
            {saveDir || "…"}
          </button>
          <button className="link" onClick={queue.changeSaveDir} disabled={isRunning}>{t("change")}</button>
          <button className="link ml-auto shrink-0" onClick={() => (queue.signedIn ? youtubeSignOut() : youtubeSignIn(t("signWindow")))} disabled={isRunning} title={t("signHint")}>
            {queue.signedIn ? t("signOut") : t("signIn")}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <p className="muted min-w-0 flex-1 truncate" role="status" title={translate(setupStatus)}>
            {setupStatus
              ? translate(setupStatus)
              : items.length ? t("summary", { total: items.length, done }) : t("ready")}
          </p>
          {done > 0 && <button className="link shrink-0" onClick={queue.clearDone}>{t("clear")}</button>}
          <select
            className="field py-1 text-xs shrink-0"
            aria-label={t("language")}
            value={lang}
            onChange={(e) => {
              setLang(e.currentTarget.value as Lang);
              setLanguage(lang);
            }}
          >
            {languages.map(([code, name]) => (
              <option key={code} value={code}>{name}</option>
            ))}
          </select>
          {isRunning ? (
            <button className="secondary" onClick={queue.cancel}>{t("stop")}{pending ? ` (${pending})` : ""}</button>
          ) : (
            <button id="start-queue-btn" className="primary" onClick={queue.start} disabled={!ready}>
              <Icon name="download" /> {t("download")}{ready > 1 ? ` (${ready})` : ""}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

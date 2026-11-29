"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { countSession, isIOS, promptInstall, canPrompt, shouldShowInstallNote } from "@/lib/install";
import { blankNote, deleteNote, isEmpty, listNotes, newestSpread, saveNote, type Note } from "@/lib/notes";
import { applyTheme, read as readSettings, setSettings, useSettings } from "@/lib/settings";
import { Editor } from "./Editor";
import { SearchIcon, SettingsIcon } from "./Icons";
import { Notebook } from "./Notebook";
import { SearchSlip } from "./SearchSlip";
import { Settings } from "./Settings";
import { SummarySlip } from "./SummarySlip";

type View = { v: "notebook" } | { v: "editor"; id: string; fresh?: boolean } | { v: "settings" };

const readURL = (): View => {
  const q = new URLSearchParams(location.search);
  if (q.get("note")) return { v: "editor", id: q.get("note")! };
  if (q.get("view") === "settings") return { v: "settings" };
  return { v: "notebook" };
};
const urlFor = (v: View) => (v.v === "editor" ? `/app?note=${v.id}` : v.v === "settings" ? "/app?view=settings" : "/app");
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function HeedApp() {
  const settings = useSettings();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [view, setView] = useState<View>({ v: "notebook" });
  const [spread, setSpread] = useState<number | null>(null);
  const [slip, setSlip] = useState<null | { t: "search" } | { t: "summary"; note: Note }>(null);
  const [installNote, setInstallNote] = useState(false);
  const keyboardBridge = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const st = readSettings(); // not `settings`: that's the server default during hydration
    applyTheme(st.theme, st.textSize);
    countSession();
    setInstallNote(shouldShowInstallNote());
    (async () => {
      if (process.env.NODE_ENV !== "production" && location.search.includes("seed=1")) await (await import("@/lib/seed")).seed();
      const v = readURL();
      // empty notes left behind (e.g. via the browser back button) are tidied up on the next load
      const all = await listNotes();
      const stray = all.filter((n) => isEmpty(n) && !n.summary && !(v.v === "editor" && v.id === n.id));
      await Promise.all(stray.map((n) => deleteNote(n.id)));
      setNotes(all.filter((n) => !stray.includes(n)));
      setView(v);
    })();
    const pop = () => setView(readURL());
    window.addEventListener("popstate", pop);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").then(async () => {
        // cache what this page already loaded so the first visit works offline too
        const reg = await navigator.serviceWorker.ready;
        const urls = performance.getEntriesByType("resource").map((e) => e.name).filter((u) => u.startsWith(location.origin) && !u.includes("/api/"));
        reg.active?.postMessage({ cache: [...urls, "/app"] });
      }).catch(() => {});
    }
    return () => window.removeEventListener("popstate", pop);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Change view inside a View Transition when available. `el` is the notebook page to morph from or to. */
  const transition = useCallback((next: View, kind: "zoom" | "flip", el?: HTMLElement | null, after?: () => void) => {
    const apply = () => {
      flushSync(() => setView(next));
      history[next.v === "notebook" ? "replaceState" : "pushState"]({}, "", urlFor(next));
      after?.();
    };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
    if (!doc.startViewTransition) return apply();
    const motion = !reduced();
    if (motion && el) el.style.viewTransitionName = "paper";
    document.documentElement.dataset.vt = kind;
    const t = doc.startViewTransition(() => {
      if (el) el.style.viewTransitionName = "";
      apply();
      if (!motion) return;
      // zooming back out: morph into the page we came from
      if (next.v === "notebook" && view.v === "editor") {
        const target = document.querySelector<HTMLElement>(`[data-note="${view.id}"]`);
        if (target) target.style.viewTransitionName = "paper";
      }
    });
    t.finished.finally(() => {
      delete document.documentElement.dataset.vt;
      document.querySelectorAll<HTMLElement>("[data-note]").forEach((p) => (p.style.viewTransitionName = ""));
    });
  }, [view]);

  if (!notes) return <div className="shell" aria-busy="true" />;

  const openNote = (n: Note, el?: HTMLElement | null) => {
    setSettings({ lastOpened: n.id });
    const idx = notes.findIndex((x) => x.id === n.id);
    setSpread(Math.floor((idx + 1) / 2));
    transition({ v: "editor", id: n.id }, "zoom", el);
  };

  const newNote = async (el: HTMLElement) => {
    keyboardBridge.current?.focus(); // iOS only raises the keyboard from a focus inside the tap
    const n = blankNote(settings.mode);
    await saveNote(n);
    flushSync(() => setNotes([...notes, n])); // the editor must see the new note in the same commit
    setSettings({ lastOpened: n.id });
    transition({ v: "editor", id: n.id, fresh: true }, "flip", el);
  };

  const closeEditor = async (n: Note) => {
    let list = notes.map((x) => (x.id === n.id ? n : x));
    if (isEmpty(n) && !n.summary) {
      await deleteNote(n.id);
      list = list.filter((x) => x.id !== n.id);
    }
    setNotes(list);
    const idx = list.findIndex((x) => x.id === n.id);
    setSpread(idx < 0 ? newestSpread(list.length) : Math.floor((idx + 1) / 2));
    transition({ v: "notebook" }, "zoom");
  };

  if (view.v === "editor") {
    const idx = notes.findIndex((x) => x.id === view.id);
    if (idx < 0) {
      queueMicrotask(() => { history.replaceState({}, "", "/app"); setView({ v: "notebook" }); });
      return null;
    }
    return (
      <Editor
        key={view.id}
        initial={notes[idx]}
        pageNumber={idx + 1}
        focusTitle={!!view.fresh}
        translation={settings.translation}
        includePrayers={settings.includePrayers}
        onBack={closeEditor}
        onLeave={(n) => setNotes((ns) => ns!.map((x) => (x.id === n.id ? n : x)))}
      />
    );
  }

  if (view.v === "settings")
    return <Settings onBack={() => { setView({ v: "notebook" }); history.replaceState({}, "", "/app"); }} />;

  return (
    <div className="shell">
      <input ref={keyboardBridge} aria-hidden tabIndex={-1} style={{ position: "fixed", opacity: 0, height: 0, width: 0, top: 0 }} />
      <header className="topbar">
        <a className="wordmark" href="/">heed</a>
        <div className="actions">
          <button className="iconbtn" aria-label="Search notes" onClick={() => setSlip({ t: "search" })}><SearchIcon /></button>
          <button className="iconbtn" aria-label="Settings" onClick={() => { setView({ v: "settings" }); history.pushState({}, "", "/app?view=settings"); }}><SettingsIcon /></button>
        </div>
      </header>
      <Notebook
        notes={notes}
        spread={spread}
        lastOpened={settings.lastOpened}
        onSpread={setSpread}
        onOpen={openNote}
        onNew={newNote}
        onSummary={(note) => setSlip({ t: "summary", note })}
      />
      {installNote && (
        <p className="desknote">
          {isIOS() ? "Keep Heed on your home screen: tap Share, then Add to Home Screen." : "Keep Heed on your home screen for offline notes."}
          {canPrompt() && <button className="link" onClick={() => { promptInstall(); setInstallNote(false); }}>Install</button>}
          <button className="link quiet" onClick={() => setInstallNote(false)}>Not now</button>
        </p>
      )}
      {slip?.t === "search" && (
        <SearchSlip notes={notes} onClose={() => setSlip(null)} onPick={(n) => { setSlip(null); openNote(n, null); }} />
      )}
      {slip?.t === "summary" && (
        <SummarySlip
          note={slip.note}
          includePrayers={settings.includePrayers}
          translation={settings.translation}
          onClose={() => setSlip(null)}
          onSaved={(summary) => {
            const updated = { ...slip.note, summary };
            saveNote(updated);
            setNotes((ns) => ns!.map((x) => (x.id === updated.id ? updated : x)));
          }}
        />
      )}
    </div>
  );
}

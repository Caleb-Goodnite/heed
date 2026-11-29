"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { countSession, isIOS, promptInstall, canPrompt, shouldShowInstallNote } from "@/lib/install";
import { blankNote, deleteNote, isEmpty, listNotes, saveNote, type Note } from "@/lib/notes";
import { applyTheme, read as readSettings, setSettings, useSettings } from "@/lib/settings";
import { Editor } from "./Editor";
import { PlusIcon, SearchIcon, SettingsIcon } from "./Icons";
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
  const [anchor, setAnchor] = useState<number | null>(null);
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
      const authReturn = new URLSearchParams(location.hash.slice(1));
      const returning = authReturn.has("access_token") || authReturn.has("error_code");
      const v = returning ? { v: "settings" as const } : readURL();
      if (returning) history.replaceState({}, "", `${urlFor(v)}${location.hash}`);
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
  const transition = useCallback((next: View, kind: "zoom" | "flip", el?: HTMLElement | null, before?: () => void) => {
    const apply = () => {
      flushSync(() => { before?.(); setView(next); });
      history[next.v === "notebook" ? "replaceState" : "pushState"]({}, "", urlFor(next));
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

  if (!notes) return <main className="site-width" aria-busy="true"><p>Opening your dashboard…</p></main>;

  const openNote = (n: Note, el?: HTMLElement | null) => {
    setSettings({ lastOpened: n.id });
    const idx = notes.findIndex((x) => x.id === n.id);
    setAnchor(idx + 1);
    transition({ v: "editor", id: n.id }, "zoom", el);
  };

  const newNote = async (el?: HTMLElement) => {
    keyboardBridge.current?.focus(); // iOS only raises the keyboard from a focus inside the tap
    const n = blankNote(settings.mode);
    await saveNote(n);
    setSettings({ lastOpened: n.id });
    transition({ v: "editor", id: n.id, fresh: true }, "flip", el, () => setNotes((list) => [...list!, n]));
  };

  const closeEditor = async (n: Note) => {
    let list = notes.map((x) => (x.id === n.id ? n : x));
    if (isEmpty(n) && !n.summary) {
      await deleteNote(n.id);
      list = list.filter((x) => x.id !== n.id);
    }
    setNotes(list);
    const idx = list.findIndex((x) => x.id === n.id);
    setAnchor(idx < 0 ? (list.length || 1) : idx + 1);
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
    return <Settings onBack={async () => { setNotes(await listNotes()); setView({ v: "notebook" }); history.replaceState({}, "", "/app"); }} />;

  return (
    <div className="shell">
      <input ref={keyboardBridge} aria-hidden tabIndex={-1} style={{ position: "fixed", opacity: 0, height: 0, width: 0, top: 0 }} />
      <header className="topbar">
        <div className="topbar-inner site-width">
          <a className="wordmark" href="/">heed</a>
          <div className="actions">
            <a className="link quiet" href="/app?view=settings#account">Account</a>
            <button className="iconbtn" aria-label="Search notes" onClick={() => setSlip({ t: "search" })}><SearchIcon /></button>
            <button className="iconbtn" aria-label="Settings" onClick={() => { setView({ v: "settings" }); history.pushState({}, "", "/app?view=settings"); }}><SettingsIcon /></button>
          </div>
        </div>
      </header>
      <main className="dashboard site-width">
        <div className="dashboard-heading">
          <div><h1>Sermon notes</h1><p>{notes.length ? `${notes.length} saved ${notes.length === 1 ? "note" : "notes"}` : "Your notes are saved on this device."}</p></div>
          <button className="btn" onClick={() => newNote(document.querySelector<HTMLElement>(".slot:not([inert]) [data-new]") ?? undefined)}><PlusIcon /> New note</button>
        </div>
        <Notebook
          notes={notes}
          anchor={anchor}
          lastOpened={settings.lastOpened}
          onPage={setAnchor}
          onOpen={openNote}
          onNew={newNote}
          onSummary={(note) => setSlip({ t: "summary", note })}
        />
      </main>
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

"use client";
import { useEffect, useRef, useState } from "react";
import type { Note, Summary } from "@/lib/notes";
import { Slip } from "./Slip";

type State =
  | { s: "loading" }
  | { s: "show"; summary: Summary }
  | { s: "message"; text: string };

type Resp = { summary?: Omit<Summary, "createdAt" | "noteRev">; thin?: boolean; reason?: string; error?: string };

/** The fields a summary may use. Prayer only goes when the user opted in. */
export function summaryPayload(n: Note, includePrayers: boolean) {
  const { title, speaker, series, passage, mode, mainPoint, keyVerses, whatStoodOut, application, body, prayer } = n;
  return { title, speaker, series, passage, mode, mainPoint, keyVerses, whatStoodOut, application, body, keywords: n.keywords, entries: n.entries, ...(includePrayers ? { prayer } : {}) };
}

export function SummarySlip({ note, includePrayers, translation, onSaved, onClose }: { note: Note; includePrayers: boolean; translation: string; onSaved: (s: Summary) => void; onClose: () => void }) {
  const [st, setSt] = useState<State>(note.summary ? { s: "show", summary: note.summary } : { s: "loading" });

  const started = useRef(false);
  const generate = async () => {
    setSt({ s: "loading" });
    if (!navigator.onLine) return setSt({ s: "message", text: "You're offline. Summaries need a connection; your note is saved here." });
    try {
      const res = await fetch("/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: summaryPayload(note, includePrayers), translation, includePrayers }),
      });
      const r: Resp = await res.json();
      if (r.error === "unconfigured") return setSt({ s: "message", text: "AI summaries aren't set up on this server yet. Your note is safe." });
      if (r.error === "busy") return setSt({ s: "message", text: "Summaries are busy right now. Try again in a few seconds." });
      if (res.status === 413 || res.status === 400) return setSt({ s: "message", text: "This note is too long to summarize as-is." });
      if (r.thin) return setSt({ s: "message", text: r.reason || "There isn't quite enough here to summarize yet. Add a little more and try again." });
      if (!res.ok || !r.summary) return setSt({ s: "message", text: "The summary didn't come through. Your note is safe; please try again." });
      const summary: Summary = { ...r.summary, createdAt: Date.now(), noteRev: note.rev };
      onSaved(summary);
      setSt({ s: "show", summary });
    } catch {
      setSt({ s: "message", text: "Couldn't reach the server. Your note is safe; try again when you're online." });
    }
  };

  useEffect(() => {
    if (!note.summary && !started.current) { started.current = true; void generate(); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Slip label="AI summary" onClose={onClose}>
      {st.s === "loading" && <p className="muted" aria-live="polite">Reading what you wrote…</p>}
      {st.s === "show" && <SummaryView summary={st.summary} stale={st.summary.noteRev !== note.rev} onRefresh={generate} />}
      {st.s === "message" && <p>{st.text}</p>}
      <div className="row-actions">
        {st.s === "message" && <button className="link" onClick={generate}>Try again</button>}
        <button className="link quiet" onClick={onClose}>Close</button>
      </div>
    </Slip>
  );
}

function SummaryView({ summary, stale, onRefresh }: { summary: Summary; stale?: boolean; onRefresh?: () => void }) {
  return (
    <>
      <span className="tag">Based on what you wrote</span>
      <h2>{summary.corePoint}</h2>
      {summary.keyVerses.length > 0 && (
        <>
          <span className="tag" style={{ marginTop: 24 }}>Key verses</span>
          {summary.keyVerses.map((v) => (
            <p key={v.ref}>
              <strong style={{ fontWeight: 500 }}>{v.ref}</strong> <span className="muted sans">{v.translation}</span>
              {v.text && <><br />{v.text}</>}
            </p>
          ))}
        </>
      )}
      <span className="tag">Takeaways</span>
      <ul>{summary.takeaways.map((t, i) => <li key={i}>{t}</li>)}</ul>
      <span className="tag">This week</span>
      <p className="apply">{summary.application}</p>
      {stale && onRefresh && (
        <p className="muted sans">
          Written before your last edit. <button className="link" onClick={onRefresh}>Refresh</button>
        </p>
      )}
    </>
  );
}

"use client";
import { useMemo, useState } from "react";
import { searchableText, type Note } from "@/lib/notes";
import { fmtDate } from "./Notebook";
import { Slip } from "./Slip";

export function SearchSlip({ notes, onPick, onClose }: { notes: Note[]; onPick: (n: Note) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    // shortcut: linear scan, fine for a few thousand notes; add a Dexie word index if it ever feels slow
    return notes.filter((n) => searchableText(n).some((text) => text.toLowerCase().includes(t))).reverse().slice(0, 50);
  }, [q, notes]);

  return (
    <Slip label="Search notes" onClose={onClose} top>
      <label className="sr-only" htmlFor="search-q">Search notes</label>
      <input id="search-q" className="textin" type="text" role="searchbox" enterKeyHint="search" autoComplete="off" autoFocus placeholder="Search your notes" value={q} onChange={(e) => setQ(e.target.value)} />
      {q.trim() && (
        <p className="muted sans" aria-live="polite" style={{ margin: 0 }}>
          {hits.length === 0 ? "Nothing matches yet." : `${hits.length} note${hits.length === 1 ? "" : "s"}`}
        </p>
      )}
      <ul className="results">
        {hits.map((n) => (
          <li key={n.id}>
            <button onClick={() => onPick(n)}>
              <span className="r-title">{n.title.trim() || "Untitled"}</span>
              <span className="r-meta">{fmtDate(n.date)}{n.speaker && ` · ${n.speaker}`}</span>
            </button>
          </li>
        ))}
      </ul>
      <button className="link quiet" onClick={onClose}>Close</button>
    </Slip>
  );
}

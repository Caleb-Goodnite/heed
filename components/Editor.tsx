"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { findRefs, formatRef, type VerseRef } from "@/lib/bible/parse";
import { saveNote, type Note, type TextField } from "@/lib/notes";
import { VerseSlip } from "./VerseSlip";
import { SummarySlip } from "./SummarySlip";

const GUIDED: { field: TextField; label: string; prompt: string; emph?: boolean }[] = [
  { field: "mainPoint", label: "Main Point", prompt: "What was the one big idea?" },
  { field: "keyVerses", label: "Key Verses", prompt: "Passages read or quoted, one per line" },
  { field: "whatStoodOut", label: "What Stood Out", prompt: "A line, a story, a question that stuck" },
  { field: "application", label: "Application", prompt: "What will you do differently this week?", emph: true },
  { field: "prayer", label: "Prayer", prompt: "A short prayer in response" },
];
const REF_FIELDS: TextField[] = ["passage", "mainPoint", "keyVerses", "whatStoodOut", "application", "prayer", "body"];

function scanRefs(n: Note) {
  const out: Partial<Record<TextField, VerseRef[]>> = {};
  for (const f of REF_FIELDS) {
    const seen = new Set<string>();
    out[f] = findRefs(n[f]).filter((r) => !seen.has(formatRef(r)) && seen.add(formatRef(r)));
  }
  return out;
}

function Area({ value, onChange, ...rest }: { value: string; onChange: (v: string) => void } & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value">) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const t = ref.current!;
    t.style.height = "auto";
    t.style.height = `${t.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} rows={1} className="field" value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

type Props = { initial: Note; pageNumber: number; focusTitle: boolean; translation: string; includePrayers: boolean; onBack: (n: Note) => void; onLeave: (n: Note) => void };

export function Editor({ initial, pageNumber, focusTitle, translation, includePrayers, onBack, onLeave }: Props) {
  const [note, setNote] = useState(initial);
  const [refs, setRefs] = useState(() => scanRefs(initial));
  const [verse, setVerse] = useState<VerseRef | null>(null);
  const [overview, setOverview] = useState(false);
  const latest = useRef(note);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const title = useRef<HTMLInputElement>(null);

  const flush = async () => {
    clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    await saveNote(latest.current);
  };

  const update = (patch: Partial<Note>) => {
    const next = { ...latest.current, ...patch, updatedAt: Date.now(), rev: latest.current.rev + 1 };
    latest.current = next;
    dirty.current = true;
    setNote(next);
    clearTimeout(timer.current);
    // save and look for verse references whenever typing pauses
    timer.current = setTimeout(() => {
      flush();
      setRefs(scanRefs(latest.current));
    }, 450);
  };
  const set = (f: TextField) => (v: string) => update({ [f]: v });

  useEffect(() => {
    if (focusTitle) title.current?.focus();
    const hide = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", hide);
      flush();
      onLeave(latest.current); // covers the browser back button too

    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const back = async () => {
    await flush();
    onBack(latest.current);
  };

  const refLinks = (f: TextField) =>
    refs[f]?.length ? (
      <div className="refs">
        {refs[f]!.map((r) => (
          <button key={formatRef(r)} className="link" onClick={() => setVerse(r)}>{formatRef(r)}</button>
        ))}
      </div>
    ) : null;

  const addToKeyVerses = (label: string) => {
    const cur = latest.current.keyVerses;
    if (cur.split("\n").some((l) => l.trim() === label)) return;
    update({ keyVerses: cur.trim() ? `${cur.replace(/\s+$/, "")}\n${label}` : label });
    setTimeout(() => setRefs(scanRefs(latest.current)));
  };

  return (
    <div className="sheet-wrap">
      <main className="sheet" style={{ viewTransitionName: "paper" }}>
        <div className="sheet-bar">
          <button className="link" onClick={back}>‹ Notebook</button>
          <button className="link" onClick={async () => { await flush(); setOverview(true); }}>Overview</button>
        </div>
        <div className="sheet-body fade">
          <label className="sr-only" htmlFor="f-date">Date</label>
          <input id="f-date" className="field date" type="date" value={note.date} onChange={(e) => update({ date: e.target.value })} />
          <div className="row">
            <input ref={title} className="field title" aria-label="Title" placeholder="Title" value={note.title} onChange={(e) => update({ title: e.target.value })} enterKeyHint="next" autoCapitalize="words" />
          </div>
          {(["speaker", "series", "passage"] as const).map((f) => (
            <div className="row" key={f}>
              <input className="field meta" aria-label={cap(f)} placeholder={f === "passage" ? "Main passage" : cap(f)} value={note[f]} onChange={(e) => set(f)(e.target.value)} autoCapitalize="words" />
              {f === "passage" && refLinks("passage")}
            </div>
          ))}

          {note.mode === "guided" ? (
            GUIDED.map((g) => (
              <div key={g.field} className={`row${g.emph ? " emph" : ""}`}>
                <label className={`label${g.emph ? " emph" : ""}`} htmlFor={`f-${g.field}`}>{g.label}</label>
                <Area id={`f-${g.field}`} value={note[g.field]} onChange={set(g.field)} placeholder={g.prompt} />
                {refLinks(g.field)}
              </div>
            ))
          ) : (
            <div className="row" style={{ marginTop: "var(--line)" }}>
              <label className="sr-only" htmlFor="f-body">Notes</label>
              <Area id="f-body" value={note.body} onChange={set("body")} placeholder="Write freely…" style={{ minHeight: "calc(var(--line) * 6)" }} />
              {refLinks("body")}
            </div>
          )}
        </div>
        <span className="sheet-pnum">{pageNumber}</span>
      </main>

      {verse && (
        <VerseSlip
          verseRef={verse}
          initialTranslation={translation}
          onAdd={note.mode === "guided" ? addToKeyVerses : undefined}
          onClose={() => setVerse(null)}
        />
      )}
      {overview && (
        <SummarySlip
          note={note}
          includePrayers={includePrayers}
          translation={translation}
          onSaved={(summary) => {
            // stored without bumping rev, so it isn't marked stale
            latest.current = { ...latest.current, summary };
            setNote(latest.current);
            saveNote(latest.current);
          }}
          onClose={() => setOverview(false)}
        />
      )}
    </div>
  );
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { findRefs, formatRef, type VerseRef } from "@/lib/bible/parse";
import { saveNote, type Entry, type Note, type TextField } from "@/lib/notes";
import { VerseSlip } from "./VerseSlip";
import { SummarySlip } from "./SummarySlip";

const RESPONSE: { field: TextField; label: string; prompt: string; emph?: boolean }[] = [
  { field: "mainPoint", label: "Main Point", prompt: "What was the one big idea?" },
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
  const entryFocus = useRef<number | null>(null);
  const entries = note.entries ?? [];
  useLayoutEffect(() => {
    if (entryFocus.current === null) return;
    document.getElementById(`entry-${entryFocus.current}-start`)?.focus();
    entryFocus.current = null;
  }, [note.entries]);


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

  const links = (found: VerseRef[]) => found.length ? (
    <div className="refs">
      {found.map((r, i) => <button key={i} className="link" onClick={() => setVerse(r)}>{formatRef(r)}</button>)}
    </div>
  ) : null;
  const refLinks = (f: TextField) => links(refs[f] ?? []);

  const append = (kind: Entry["kind"], reference = "") => {
    const previous = latest.current.entries ?? [];
    if (reference && previous.some((entry) => entry.reference.trim() === reference)) return;
    if (!reference) entryFocus.current = previous.length;
    update({ entries: [...previous, { kind, reference, text: "" }] });
  };
  const editEntry = (i: number, patch: Partial<Entry>) => update({
    entries: latest.current.entries!.map((entry, j) => i === j ? { ...entry, ...patch } : entry),
  });

  return (
    <div className="sheet-wrap">
      <main className="sheet" style={{ viewTransitionName: "paper" }}>
        <div className="sheet-bar">
          <button className="link" onClick={back}>‹ Notebook</button>
          <button className="link" onClick={async () => { await flush(); setOverview(true); }}>AI summary</button>
        </div>
        <div className="sheet-body fade">
          <label className="sr-only" htmlFor="f-date">Date</label>
          <input id="f-date" className="field date" type="date" value={note.date} onChange={(e) => update({ date: e.target.value })} />
          <div className="row">
            <label className="sr-only" htmlFor="note-title">Title</label>
            <input id="note-title" ref={title} className="field title" placeholder="Sermon title" value={note.title} onChange={(e) => update({ title: e.target.value })} enterKeyHint="next" autoCapitalize="words" />
          </div>
          <div className="row">
            <label className="label" htmlFor="note-keywords">Keywords</label>
            <input id="note-keywords" className="field meta" placeholder="Friendship, old habits, new life…" value={note.keywords ?? ""} maxLength={500} onChange={(e) => update({ keywords: e.target.value })} />
          </div>
          <details className="note-details" open={Boolean(initial.speaker || initial.series || initial.passage) || undefined}>
            <summary>Sermon details</summary>
            {(["speaker", "series", "passage"] as const).map((f) => (
              <div className="row" key={f}>
                <label className="label" htmlFor={`detail-${f}`}>{f === "passage" ? "Main passage" : cap(f)}</label>
                <input id={`detail-${f}`} className="field meta" value={note[f]} onChange={(e) => set(f)(e.target.value)} autoCapitalize="words" />
                {f === "passage" && refLinks("passage")}
              </div>
            ))}
          </details>

          {note.mode === "guided" ? (
            <>
              <section className="outline" aria-labelledby="outline-heading">
                <h2 id="outline-heading">Sermon outline</h2>
                {!entries.length && <p className="outline-hint">Keep each verse with the point it made. Add headings or write down a question or quote as you go.</p>}
                {entries.map((entry, i) => {
                  const id = `entry-${i}-start`;
                  const label = entry.kind === "verse" ? "Verse" : entry.kind === "heading" ? "Section heading" : "Thought or quote";
                  const input = entry.kind === "verse" ? entry.reference : entry.text;
                  return (
                    <div key={i} className={`outline-entry row entry-${entry.kind}`}>
                      <div className="entry-bar">
                        <label className="label" htmlFor={id}>{label}</label>
                        <button className="link quiet" aria-label={`Remove ${label.toLowerCase()} ${i + 1}`} onClick={() => {
                          if (input.trim() || entry.text.trim()) {
                            if (!confirm("Remove this entry from your note?")) return;
                          }
                          update({ entries: latest.current.entries!.filter((_, j) => i !== j) });
                        }}>Remove</button>
                      </div>
                      {entry.kind === "thought" ? (
                        <Area id={id} value={entry.text} placeholder="Write what stood out…" onChange={(text) => editEntry(i, { text })} />
                      ) : <input id={id} className="field" maxLength={entry.kind === "verse" ? 200 : 500} placeholder={entry.kind === "verse" ? "e.g. Ephesians 4:24" : "e.g. Putting on the new self"} value={input} onChange={(e) => editEntry(i, entry.kind === "verse" ? { reference: e.target.value } : { text: e.target.value })} />}
                      {entry.kind === "verse" && <>
                        {links(findRefs(entry.reference))}
                        <label className="label takeaway" htmlFor={`point-${i}`}>Key point</label>
                        <Area id={`point-${i}`} value={entry.text} placeholder="What did the speaker say about this verse?" onChange={(text) => editEntry(i, { text })} />
                      </>}
                      {links(findRefs(entry.text))}
                    </div>
                  );
                })}
                <div className="outline-actions">
                  <button className="btn" onClick={() => append("verse")}>Add verse &amp; point</button>
                  <button className="link" onClick={() => append("heading")}>Add heading</button>
                  <button className="link" onClick={() => append("thought")}>Add thought</button>
                </div>
              </section>
              {note.keyVerses || note.whatStoodOut ? <details className="note-details" open>
                <summary>Earlier notes</summary>
                {([ ["keyVerses", "Key verses"], ["whatStoodOut", "What stood out"] ] as const).map(([field, label]) => (
                  <div className="row" key={field}>
                    <label className="label" htmlFor={`f-${field}`}>{label}</label>
                    <Area id={`f-${field}`} value={note[field]} onChange={set(field)} />
                    {refLinks(field)}
                  </div>
                ))}
              </details> : null}
              {RESPONSE.map((g) => (
                <div key={g.field} className={`row${g.emph ? " emph" : ""}`}>
                  <label className={`label${g.emph ? " emph" : ""}`} htmlFor={`f-${g.field}`}>{g.label}</label>
                  <Area id={`f-${g.field}`} value={note[g.field]} onChange={set(g.field)} placeholder={g.prompt} />
                  {refLinks(g.field)}
                </div>
              ))}
            </>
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
          onAdd={note.mode === "guided" ? (reference) => append("verse", reference) : undefined}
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

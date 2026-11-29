"use client";
import { useEffect, useState } from "react";
import { formatRef, type VerseRef } from "@/lib/bible/parse";
import { TRANSLATIONS } from "@/lib/bible/translations";
import { cacheVerse, getCachedVerse } from "@/lib/notes";
import { Slip } from "./Slip";

/** Cache-first verse lookup: IndexedDB, then our server proxy. */
export async function loadVerse(label: string, t: string): Promise<string> {
  const hit = await getCachedVerse(label, t);
  if (hit) return hit.text;
  if (!navigator.onLine) throw new Error("offline");
  const res = await fetch(`/api/verse?ref=${encodeURIComponent(label)}&t=${t}`);
  if (!res.ok) throw new Error(res.status === 503 ? "unconfigured" : "failed");
  const { text } = (await res.json()) as { text: string };
  await cacheVerse(label, t, text);
  return text;
}

const MESSAGES: Record<string, string> = {
  offline: "This passage isn't saved on this device yet. It will load next time you're online.",
  unconfigured: "Bible text isn't set up on this server yet.",
  failed: "Couldn't load this passage just now. Try again in a moment.",
};

export function VerseSlip({ verseRef, initialTranslation, onAdd, onClose }: { verseRef: VerseRef; initialTranslation: string; onAdd?: (label: string) => void; onClose: () => void }) {
  const label = formatRef(verseRef);
  const [t, setT] = useState(initialTranslation);
  const [state, setState] = useState<{ text?: string; error?: string }>({});
  const [added, setAdded] = useState(false);

  useEffect(() => {
    let live = true;
    setState({});
    loadVerse(label, t).then(
      (text) => live && setState({ text }),
      (e: Error) => live && setState({ error: MESSAGES[e.message] ?? MESSAGES.failed }),
    );
    return () => { live = false; };
  }, [label, t]);

  return (
    <Slip label={label} onClose={onClose}>
      <span className="tag">{t}</span>
      <h2>{label}</h2>
      <div className="switch" role="group" aria-label="Translation">
        {TRANSLATIONS.map((x) => (
          <button key={x.id} className="link" aria-pressed={x.id === t} onClick={() => setT(x.id)}>{x.id}</button>
        ))}
      </div>
      <div className="verse" aria-live="polite">
        {state.text ?? (state.error ? <span className="muted">{state.error}</span> : <span className="muted">Opening…</span>)}
      </div>
      <div className="row-actions">
        {onAdd && (
          <button className="btn" disabled={added} onClick={() => { onAdd(label); setAdded(true); }}>
            {added ? "Added" : "Add to Key Verses"}
          </button>
        )}
        <button className="link quiet" onClick={onClose}>Close</button>
      </div>
    </Slip>
  );
}

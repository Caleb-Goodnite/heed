"use client";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { keyPoints, mainVerse, pageAt, type Note } from "@/lib/notes";

export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return y ? new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
};

const wide = () => matchMedia("(min-width: 760px)");
const subscribe = (notify: () => void) => {
  const query = wide();
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

type Props = {
  notes: Note[];
  anchor: number | null;
  lastOpened?: string;
  onPage: (p: number) => void;
  onOpen: (note: Note, el: HTMLElement) => void;
  onNew: (el?: HTMLElement) => void;
  onSummary: (note: Note) => void;
};

export function Notebook(props: Props) {
  const double = useSyncExternalStore(subscribe, () => wide().matches, () => false);
  return <Pages key={String(double)} {...props} size={double ? 2 : 1} />;
}

function Pages({ notes, anchor, lastOpened, onPage, onOpen, onNew, onSummary, size }: Props & { size: number }) {
  const n = notes.length;
  const first = size === 2 ? 0 : 1;
  const total = Math.ceil((n + 2 - first) / size);
  const [cur, setCur] = useState(() => Math.floor((Math.max(first, Math.min(n + 1, anchor ?? (n || 1))) - first) / size));
  const shelf = useRef<HTMLDivElement>(null);
  const current = useRef(cur);
  const frame = useRef(0);

  useLayoutEffect(() => {
    const el = shelf.current!;
    const fit = () => { el.scrollLeft = current.current * el.clientWidth; };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(el);
    return () => { resize.disconnect(); cancelAnimationFrame(frame.current); };
  }, []);

  const go = (target: number) => {
    const el = shelf.current!;
    if (target >= 0 && target < total) el.scrollTo({ left: target * el.clientWidth, behavior: reduced() ? "instant" : "smooth" });
  };

  const scroll = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = shelf.current;
      if (!el?.clientWidth) return;
      const pos = el.scrollLeft / el.clientWidth;
      const i = Math.max(0, Math.min(total - 1, Math.round(pos)));
      if (i !== current.current) {
        current.current = i;
        setCur(i);
        onPage(Math.min(n + 1, first + i * size));
      }
      el.querySelectorAll<HTMLElement>("[data-slot]").forEach((slot) => {
        const offset = Math.max(-1, Math.min(1, Number(slot.dataset.slot) - pos));
        slot.style.setProperty("--turn", `${offset * -36}deg`);
        slot.style.setProperty("--shade", String(Math.abs(offset) * 0.28));
        slot.style.transformOrigin = offset > 0 ? "left center" : "right center";
      });
    });
  };

  const renderPage = (p: number) => {
    const side = size === 1 ? "single" : p % 2 === 0 ? "left" : "right";
    const kind = pageAt(p, n);
    const cls = `page ${side}`;
    if (kind.kind === "cover") return <div key={p} className={`${cls} cover`}><div><span>Heed</span><p>“Be doers of the word,<br />and not hearers only.”</p><small>James 1:22</small></div></div>;
    if (kind.kind === "blank") return <div key={p} className={cls} aria-hidden />;
    if (kind.kind === "new") return (
      <div key={p} className={cls} data-new>
        <div className="newpage">
          <span className="pv-date">Page {p}</span>
          <h2>{n ? "A fresh page" : "Your first page"}</h2>
          <p>{n ? "Ready for the next sermon." : "Start with a verse, then write what stood out."}</p>
          <button className="link" onClick={(e) => onNew(e.currentTarget.closest<HTMLElement>(".page") ?? undefined)}>Write a note</button>
        </div>
        <span className="pnum" aria-hidden>{p}</span>
      </div>
    );
    const note = notes[kind.index];
    const verse = mainVerse(note);
    return (
      <div key={p} className={cls} data-note={note.id}>
        {lastOpened === note.id && <span className="ribbon" aria-hidden />}
        <button className="pv" onClick={(e) => onOpen(note, e.currentTarget.parentElement!)}>
          <span className="pv-date">{fmtDate(note.date)}{note.speaker && ` / ${note.speaker}`}</span>
          <span className={`pv-title clamp${note.title.trim() ? "" : " untitled"}`}>{note.title.trim() || "Untitled"}</span>
          {note.keywords?.trim() && <span className="pv-keywords clamp">{note.keywords}</span>}
          {verse && <span className="pv-verse clamp">{verse}</span>}
          <span className="pv-points">{keyPoints(note).map((pt, i) => <span key={i} className="clamp">{pt}</span>)}</span>
        </button>
        <button className="link pv-ai" onClick={() => onSummary(note)}>AI summary</button>
        <span className="pnum" aria-label={`Page ${p}`}>{p}</span>
      </div>
    );
  };

  const from = cur * size + first;
  const numbers = Array.from({ length: size }, (_, k) => from + k).filter((p) => p > 0 && p <= n + 1);
  const label = `${numbers.length > 1 ? "Pages" : "Page"} ${numbers.join("–")} of ${n + 1}`;
  return (
    <section className="notebook" aria-label="Sermon notebook">
      <div className="shelf" ref={shelf} onScroll={scroll} onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        go(cur + (e.key === "ArrowLeft" ? -1 : 1));
      }}>
        {Array.from({ length: total }, (_, i) => (
          <div className="slot" key={i} inert={i !== cur}>
            {Math.abs(cur - i) <= 2 && <div className={`book ${size === 1 ? "one" : "spread"}`} data-slot={i}>
              {Array.from({ length: size }, (_, k) => renderPage(i * size + first + k))}
            </div>}
          </div>
        ))}
      </div>
      <div className="book-nav">
        <button className="link" onClick={() => go(cur - 1)} disabled={!cur}>Previous</button>
        <span aria-live="polite">{label}</span>
        <button className="link" onClick={() => go(cur + 1)} disabled={cur === total - 1}>Next</button>
      </div>
      {total > 1 && <p className="swipe-hint">Swipe across the paper to turn a page</p>}
    </section>
  );
}

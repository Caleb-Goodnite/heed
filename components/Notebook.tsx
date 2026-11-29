"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { keyPoints, mainVerse, newestSpread, pageAt, spreadCount, today, type Note } from "@/lib/notes";
import { PlusIcon } from "./Icons";

export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return y ? new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "";
};

type Props = {
  notes: Note[];
  spread: number | null; // null = open on the newest note
  lastOpened?: string;
  onSpread: (s: number) => void;
  onOpen: (note: Note, el: HTMLElement) => void;
  onNew: (el: HTMLElement) => void;
  onSummary: (note: Note) => void;
};

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Notebook({ notes, spread, lastOpened, onSpread, onOpen, onNew, onSummary }: Props) {
  const n = notes.length;
  const total = spreadCount(n);
  const shelf = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(() => Math.min(spread ?? newestSpread(n), total - 1));
  const [geo, setGeo] = useState({ z: 1, pw: 183 });

  // Phone portrait: 183px pages at zoom 1. Bigger screens: zoom up to 1.25 and widen pages up to a ~960px spread.
  useLayoutEffect(() => {
    const el = shelf.current!;
    const fit = () => {
      const vw = el.clientWidth, vh = el.clientHeight;
      const z = Math.max(0.8, Math.min(vw / 390, (vh - 8) / 600, 1.25));
      setGeo({ z, pw: Math.max(150, Math.floor((Math.min(vw, 960) / z - 24) / 2)) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = shelf.current!;
    el.scrollLeft = cur * el.clientWidth;
    // keep position across resizes
  }, [geo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Page-turn feel: each spread swings slightly around its inner edge as it scrolls. Transform only, so it stays on the compositor.
  const tilt = useCallback(() => {
    const el = shelf.current;
    if (!el) return;
    const w = el.clientWidth;
    const idx = Math.round(el.scrollLeft / w);
    if (idx !== cur) {
      setCur(idx);
      onSpread(idx);
    }
    if (reduced()) return;
    el.querySelectorAll<HTMLElement>(".book").forEach((b) => {
      const d = (Number(b.dataset.i) * w - el.scrollLeft) / w;
      const a = Math.max(-1, Math.min(1, d));
      b.style.transformOrigin = a > 0 ? "left center" : "right center";
      b.style.transform = Math.abs(a) < 0.001 ? "" : `perspective(1800px) rotateY(${a * -22}deg)`;
    });
  }, [cur, onSpread]);

  const raf = useRef(0);
  const onScroll = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(tilt);
  };

  const go = useCallback((s: number) => {
    const el = shelf.current!;
    const t = Math.max(0, Math.min(total - 1, s));
    el.scrollTo({ left: t * el.clientWidth, behavior: reduced() ? "auto" : "smooth" });
  }, [total]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]") || (e.target as HTMLElement).closest("input,textarea")) return;
      if (e.key === "ArrowRight") go(cur + 1);
      if (e.key === "ArrowLeft") go(cur - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [cur, go]);

  const pageName = (p: number) => {
    const k = pageAt(p, n).kind;
    return k === "cover" ? "inside cover" : k === "blank" ? "blank page" : k === "new" ? `page ${p}, new note` : `page ${p}`;
  };
  const l = pageName(cur * 2), r = pageName(cur * 2 + 1);
  const announce = /^page \d+$/.test(l) && /^page \d+$/.test(r) ? `Pages ${cur * 2} and ${cur * 2 + 1}` : `${cap(l)} and ${r}`;

  const renderPage = (p: number) => {
    const side = p % 2 === 0 ? "left" : "right";
    const k = pageAt(p, n);
    if (k.kind === "cover")
      return <div key={p} className={`page ${side} cover`}><p className="cover-line">Be doers of the word, and not hearers only. <br />James 1:22</p></div>;
    if (k.kind === "blank") return <div key={p} className={`page ${side}`} aria-hidden />;
    if (k.kind === "new")
      return (
        <div key={p} className={`page ${side}`} data-new>
          <div className="newpage">
            <span className="pv-date">{fmtDate(today())}</span>
            <button className="btn" onClick={(e) => onNew(e.currentTarget.closest(".page") as HTMLElement)}>
              <PlusIcon /> New note
            </button>
            {n === 0 && <p className="newpage-hint">Your first page. Tap New note when the sermon starts.</p>}
          </div>
          <span className="pnum">{p}</span>
        </div>
      );
    const note = notes[k.index];
    const points = keyPoints(note);
    const verse = mainVerse(note);
    return (
      <div key={p} className={`page ${side}`} data-note={note.id}>
        {lastOpened === note.id && <span className="ribbon" aria-hidden />}
        <button className="pv" onClick={(e) => onOpen(note, e.currentTarget.parentElement!)}>
          <span className="pv-date">{fmtDate(note.date)}</span>
          <h2 className={`pv-title clamp${note.title.trim() ? "" : " untitled"}`}>{note.title.trim() || "Untitled"}</h2>
          {verse && <span className="pv-verse clamp">{verse}</span>}
          {points.length > 0 && (
            <ul className="pv-points">
              {points.map((pt, i) => <li key={i} className="clamp">{pt}</li>)}
            </ul>
          )}
        </button>
        <button className="link pv-ai" onClick={() => onSummary(note)}>AI summary</button>
        <span className="pnum" aria-label={`Page ${p}`}>{p}</span>
      </div>
    );
  };

  return (
    <>
      <div
        ref={shelf}
        className="shelf"
        onScroll={onScroll}
        style={{ "--z": geo.z, "--pw": `${geo.pw}px` } as React.CSSProperties}
        aria-roledescription="notebook"
        aria-label="Notebook"
      >
        {Array.from({ length: total }, (_, i) => (
          <div className="slot" key={i} aria-hidden={i !== cur}>
            {Math.abs(i - cur) <= 2 && (
              <div className="book" data-i={i} inert={i !== cur}>
                {renderPage(i * 2)}
                {renderPage(i * 2 + 1)}
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">{announce}</p>
      <button className="sr-only navhidden prev btn" onClick={() => go(cur - 1)} disabled={cur === 0}>Previous pages</button>
      <button className="sr-only navhidden next btn" onClick={() => go(cur + 1)} disabled={cur === total - 1}>Next pages</button>
    </>
  );
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

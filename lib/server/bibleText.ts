import "server-only";
import { formatRef, type VerseRef } from "@/lib/bible/parse";
import { TRANSLATIONS, type TranslationId } from "@/lib/bible/translations";

// KJV: public-domain chapters from github.com/wldeh/bible-api, via jsDelivr with a raw GitHub fallback.
// WEB: bible-api.com (public-domain WEB, no key). The wldeh WEB files drop the second line of poetry verses.
const SOURCES = ["https://cdn.jsdelivr.net/gh/wldeh/bible-api/bibles", "https://raw.githubusercontent.com/wldeh/bible-api/main/bibles"];
const MONTH = 60 * 60 * 24 * 30;

export class BibleError extends Error {
  constructor(public code: "not_found" | "upstream") { super(code); }
}

type Row = { verse: string; text: string };

/** Folder names in the dataset are the book name, lowercased, letters and digits only. */
export const slug = (bookName: string) => (bookName === "Song of Songs" ? "songofsolomon" : bookName.toLowerCase().replace(/[^a-z0-9]/g, ""));

/**
 * The KJV files repeat every verse and glue footnotes on the end, as "<chapter>.<verse> note".
 * Cut from the first marker, drop the paragraph mark, and collapse whitespace (also joins WEB poetry lines).
 */
export function cleanVerse(raw: string, chapter: number, verse: number): string {
  const m = new RegExp(`${chapter}[.:]${verse}\\s`).exec(raw);
  const t = m ? raw.slice(0, m.index) : raw;
  return t.replace(/^[¶\s]+/, "").replace(/\s+/g, " ").replace(/\s+([,.;:!?”’)])/g, "$1").trim();
}

async function webVerses(q: string): Promise<{ chapter: number; verse: number; text: string }[]> {
  let res: Response;
  try {
    res = await fetch(`https://bible-api.com/${encodeURIComponent(q)}?translation=web`, { next: { revalidate: MONTH } });
  } catch {
    throw new BibleError("upstream");
  }
  if (res.status === 404) throw new BibleError("not_found");
  if (!res.ok) throw new BibleError("upstream");
  return ((await res.json()) as { verses: { chapter: number; verse: number; text: string }[] }).verses;
}

async function chapterRows(folder: string, book: string, chapter: number): Promise<Row[]> {
  for (const base of SOURCES) {
    try {
      const res = await fetch(`${base}/${folder}/books/${book}/chapters/${chapter}.json`, { next: { revalidate: MONTH } });
      if (res.status === 404) throw new BibleError("not_found");
      if (!res.ok) continue; // jsDelivr refuses some large packages; the raw copy still works
      const { data } = (await res.json()) as { data: Row[] };
      return data;
    } catch (e) {
      if (e instanceof BibleError) throw e;
    }
  }
  throw new BibleError("upstream");
}

async function fetchWeb(ref: VerseRef): Promise<string> {
  const book = `${ref.bookName} `;
  const last = Math.min(ref.endChapter ?? ref.chapter, ref.chapter + 2);
  const queries: string[] = [];
  if (ref.verse === undefined) for (let ch = ref.chapter; ch <= last; ch++) queries.push(`${book}${ch}`);
  else queries.push(`${book}${ref.chapter}:${ref.verse}` + (ref.endChapter && ref.endChapter !== ref.chapter ? `-${ref.endChapter}:${ref.endVerse}` : ref.endVerse ? `-${ref.endVerse}` : ""));
  const single = queries.length === 1 && ref.verse !== undefined && (ref.endVerse === undefined || ref.endVerse === ref.verse) && !ref.endChapter;
  const parts: string[] = [];
  for (const q of queries) {
    const lines: string[] = [];
    let ch = -1;
    for (const v of await webVerses(q)) {
      const text = v.text.replace(/\s+/g, " ").trim();
      if (v.chapter !== ch && ch !== -1) { parts.push(lines.join(" ")); lines.length = 0; }
      ch = v.chapter;
      lines.push(single ? text : `${v.verse} ${text}`);
    }
    if (lines.length) parts.push(lines.join(" "));
  }
  if (!parts.length) throw new BibleError("not_found");
  return parts.join("\n\n");
}

export async function fetchVerse(ref: VerseRef, t: TranslationId): Promise<{ ref: string; text: string; translation: string }> {
  if (t === "WEB") return { ref: formatRef(ref), text: await fetchWeb(ref), translation: t };
  const folder = TRANSLATIONS.find((x) => x.id === t)!.folder;
  const book = slug(ref.bookName);
  const first = ref.chapter;
  const last = ref.verse === undefined ? Math.min(ref.endChapter ?? first, first + 2) : (ref.endChapter ?? first);
  const single = ref.verse !== undefined && (ref.endVerse === undefined || (last === first && ref.endVerse === ref.verse));

  const parts: string[] = [];
  for (let ch = first; ch <= last; ch++) {
    const seen = new Set<number>();
    const lo = ch === first && ref.verse !== undefined ? ref.verse : 1;
    const hi = ch === last && ref.verse !== undefined ? (ref.endVerse ?? ref.verse) : Infinity;
    const lines: string[] = [];
    for (const r of await chapterRows(folder, book, ch)) {
      const n = Number(r.verse);
      if (!(n >= lo && n <= hi) || seen.has(n)) continue;
      seen.add(n);
      const text = cleanVerse(r.text, ch, n);
      lines.push(single ? text : `${n} ${text}`);
    }
    if (lines.length) parts.push(lines.join(" "));
  }
  if (!parts.length) throw new BibleError("not_found");
  return { ref: formatRef(ref), text: parts.join("\n\n"), translation: t };
}

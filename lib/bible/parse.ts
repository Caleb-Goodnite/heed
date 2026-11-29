import { ALIAS_PATTERN, BOOK_INDEX } from "./books";

export type VerseRef = {
  book: string; // USFM code, e.g. "JHN"
  bookName: string;
  chapter: number;
  verse?: number;
  endChapter?: number;
  endVerse?: number;
};
export type RefMatch = VerseRef & { index: number; length: number; text: string };

const NUM = "(1|2|3|iii|ii|i|first|second|third)";
const DASH = "\\s*[-–—]\\s*";
const RE = new RegExp(
  `\\b(?:${NUM}\\s*)?(${ALIAS_PATTERN})\\.?\\s*(\\d{1,3})` +
    `(?:\\s*[:.]\\s*(\\d{1,3})(?:${DASH}(\\d{1,3})(?:\\s*:\\s*(\\d{1,3}))?)?|${DASH}(\\d{1,3}))?(?![\\d:])`,
  "gi",
);
const NUM_MAP: Record<string, string> = { "1": "1", "2": "2", "3": "3", i: "1", ii: "2", iii: "3", first: "1", second: "2", third: "3" };

export function findRefs(text: string): RefMatch[] {
  const out: RefMatch[] = [];
  for (const m of text.matchAll(RE)) {
    const [whole, numRaw, bookRaw, chS, vS, aS, bS, chEndS] = m;
    const alias = bookRaw.toLowerCase().replace(/\s+/g, " ");
    let index = m.index!;
    let book = numRaw ? BOOK_INDEX.get(`${NUM_MAP[numRaw.toLowerCase()]}|${alias}`) : undefined;
    let usedNum = !!book;
    if (!book) {
      book = BOOK_INDEX.get(`|${alias}`);
      // "I Mark 4:1" style: the prefix wasn't part of the reference
      if (book && numRaw) index += whole.toLowerCase().indexOf(bookRaw.toLowerCase());
    }
    if (!book) continue;
    const end = m.index! + whole.length;
    const ch = +chS;
    let ref: VerseRef = { book: book.code, bookName: book.name, chapter: ch };
    if (vS) {
      ref.verse = +vS;
      if (bS) Object.assign(ref, { endChapter: +aS, endVerse: +bS });
      else if (aS) Object.assign(ref, { endChapter: ch, endVerse: +aS });
    } else if (chEndS) {
      ref.endChapter = +chEndS;
    } else {
      // chapter-only refs like "is 5" are too often plain words; require a capital or a book number
      if (!usedNum && bookRaw[0] === bookRaw[0].toLowerCase()) continue;
    }
    // single-chapter books: "Jude 5" and "Jude 3-4" are verses
    if (book.chapters === 1 && !vS) {
      ref = { book: book.code, bookName: book.name, chapter: 1, verse: ch };
      if (chEndS) Object.assign(ref, { endChapter: 1, endVerse: +chEndS });
    }
    if (!valid(ref, book.chapters)) continue;
    out.push({ ...ref, index, length: end - index, text: text.slice(index, end) });
  }
  return out;
}

function valid(r: VerseRef, chapters: number) {
  if (r.chapter < 1 || r.chapter > chapters) return false;
  if (r.verse !== undefined && (r.verse < 1 || r.verse > 176)) return false;
  if (r.endChapter !== undefined) {
    if (r.endChapter < r.chapter || r.endChapter > chapters) return false;
    if (r.endVerse !== undefined) {
      if (r.endVerse < 1 || r.endVerse > 176) return false;
      if (r.endChapter === r.chapter && r.endVerse < r.verse!) return false;
    }
  }
  return true;
}

export function parseRef(s: string): VerseRef | null {
  const m = findRefs(s.trim())[0];
  if (!m) return null;
  const { index, length, text, ...ref } = m;
  return ref;
}

export function formatRef(r: VerseRef): string {
  const b = r.bookName;
  if (r.verse === undefined) return r.endChapter && r.endChapter !== r.chapter ? `${b} ${r.chapter}-${r.endChapter}` : `${b} ${r.chapter}`;
  if (r.endVerse === undefined || (r.endChapter === r.chapter && r.endVerse === r.verse)) return `${b} ${r.chapter}:${r.verse}`;
  if (r.endChapter === r.chapter) return `${b} ${r.chapter}:${r.verse}-${r.endVerse}`;
  return `${b} ${r.chapter}:${r.verse}-${r.endChapter}:${r.endVerse}`;
}

/** API.Bible ids: one passage id for verse refs, or chapter ids (max 3) for chapter refs. */
export function apiIds(r: VerseRef): { kind: "passage" | "chapter"; ids: string[] } {
  const b = r.book;
  if (r.verse === undefined) {
    const last = Math.min(r.endChapter ?? r.chapter, r.chapter + 2);
    const ids: string[] = [];
    for (let c = r.chapter; c <= last; c++) ids.push(`${b}.${c}`);
    return { kind: "chapter", ids };
  }
  const start = `${b}.${r.chapter}.${r.verse}`;
  if (r.endVerse === undefined) return { kind: "passage", ids: [start] };
  return { kind: "passage", ids: [`${start}-${b}.${r.endChapter}.${r.endVerse}`] };
}

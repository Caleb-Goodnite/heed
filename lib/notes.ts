import Dexie, { type Table } from "dexie";
import { z } from "zod";

export type Mode = "guided" | "free";

export type VerseText = { ref: string; text?: string; translation: string };
export type Summary = {
  corePoint: string;
  keyVerses: VerseText[];
  takeaways: string[];
  application: string;
  createdAt: number;
  noteRev: number; // note.rev when generated, to spot stale summaries
};

export const EntrySchema = z.object({
  kind: z.enum(["verse", "heading", "thought"]),
  reference: z.string().max(200).default(""),
  text: z.string().max(100_000).default(""),
});
export type Entry = z.infer<typeof EntrySchema>;

export type Note = {
  id: string;
  createdAt: number;
  updatedAt: number;
  rev: number;
  mode: Mode;
  date: string; // YYYY-MM-DD
  title: string;
  speaker: string;
  series: string;
  passage: string;
  mainPoint: string;
  keyVerses: string;
  whatStoodOut: string;
  application: string;
  prayer: string;
  body: string; // free mode
  keywords?: string;
  entries?: Entry[];
  summary?: Summary;
};

export const TEXT_FIELDS = ["title", "speaker", "series", "passage", "mainPoint", "keyVerses", "whatStoodOut", "application", "prayer", "body"] as const;
export type TextField = (typeof TEXT_FIELDS)[number];

type CachedVerse = { key: string; ref: string; translation: string; text: string; fetchedAt: number };

class HeedDB extends Dexie {
  notes!: Table<Note, string>;
  verses!: Table<CachedVerse, string>;
  constructor() {
    super("heed");
    this.version(1).stores({ notes: "&id, createdAt", verses: "&key" });
  }
}

let _db: HeedDB | null = null;
export const db = () => (_db ??= new HeedDB());

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function blankNote(mode: Mode): Note {
  const now = Date.now();
  const empty = Object.fromEntries(TEXT_FIELDS.map((f) => [f, ""])) as Record<TextField, string>;
  return { ...empty, id: crypto.randomUUID(), createdAt: now, updatedAt: now, rev: 0, mode, date: today() };
}

export const isEmpty = (n: Note) => searchableText(n).every((value) => !value.trim());

export const searchableText = (n: Note) => [
  ...TEXT_FIELDS.map((f) => n[f]), n.keywords ?? "", ...(n.entries ?? []).flatMap((entry) => [entry.reference, entry.text]),
];

export const listNotes = () => db().notes.orderBy("createdAt").toArray();
export const getNote = (id: string) => db().notes.get(id);
export const deleteNote = (id: string) => db().notes.delete(id);

let persistAsked = false;
export async function saveNote(n: Note) {
  await db().notes.put(n);
  if (!persistAsked && typeof navigator !== "undefined" && navigator.storage?.persist) {
    persistAsked = true;
    navigator.storage.persist().catch(() => {});
  }
}

/** Up to four preview lines, taken from the user's own words. Guided notes round-robin so Application always shows. */
export function keyPoints(n: Note): string[] {
  const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
  if (n.mode === "free") return lines(n.body).filter((l) => l !== n.title.trim()).slice(0, 4);
  const outline = (n.entries ?? []).filter((entry) => entry.kind !== "heading").flatMap((entry) => lines(entry.text));
  const cols = [lines(n.mainPoint), outline, lines(n.whatStoodOut), lines(n.application)];
  const out: string[] = [];
  for (let i = 0; out.length < 4 && cols.some((c) => c.length > i); i++)
    for (const c of cols) if (c[i] && out.length < 4) out.push(c[i]);
  return out;
}

export function mainVerse(n: Note): string {
  return n.passage.trim() || n.entries?.find((entry) => entry.kind === "verse" && entry.reference.trim())?.reference.trim() || n.keyVerses.split("\n").map((l) => l.trim()).find(Boolean) || "";
}

// ---------- notebook pagination ----------
// Page 0 is the inside cover. Pages 1..n are notes. Page n+1 is the New note page. Anything else is blank.
export type PageKind = { kind: "cover" } | { kind: "note"; index: number } | { kind: "new" } | { kind: "blank" };
export const pageAt = (p: number, n: number): PageKind =>
  p === 0 ? { kind: "cover" } : p <= n ? { kind: "note", index: p - 1 } : p === n + 1 ? { kind: "new" } : { kind: "blank" };
export const spreadCount = (n: number) => Math.ceil((n + 2) / 2);
export const newestSpread = (n: number) => Math.floor(n / 2);

// ---------- export / import ----------
const VerseTextZ = z.object({ ref: z.string(), text: z.string().optional(), translation: z.string() });
const NoteZ = z.object({
  id: z.string().min(1).max(100),
  createdAt: z.number(),
  updatedAt: z.number(),
  rev: z.number().default(0),
  mode: z.enum(["guided", "free"]),
  date: z.string().max(20),
  ...Object.fromEntries(TEXT_FIELDS.map((f) => [f, z.string().max(100_000).default("")])),
  keywords: z.string().max(100_000).optional(),
  entries: z.array(EntrySchema).optional(),
  summary: z
    .object({
      corePoint: z.string(),
      keyVerses: z.array(VerseTextZ),
      takeaways: z.array(z.string()),
      application: z.string(),
      createdAt: z.number(),
      noteRev: z.number(),
    })
    .optional(),
});
const ExportZ = z.object({ app: z.literal("heed"), version: z.literal(1), notes: z.array(NoteZ) });

export async function exportJSON(): Promise<string> {
  const notes = await listNotes();
  return JSON.stringify({ app: "heed", version: 1, exportedAt: new Date().toISOString(), notes }, null, 2);
}

/** Merges by id, keeping whichever copy was edited last. Returns how many notes were added or updated. */
export async function importJSON(text: string): Promise<number> {
  const parsed = ExportZ.parse(JSON.parse(text));
  const incoming = parsed.notes as Note[];
  return db().transaction("rw", db().notes, async () => {
    let n = 0;
    for (const note of incoming) {
      const cur = await db().notes.get(note.id);
      if (!cur || cur.updatedAt < note.updatedAt) {
        await db().notes.put(note);
        n++;
      }
    }
    return n;
  });
}

// ---------- verse cache ----------
export const verseKey = (ref: string, t: string) => `${t}|${ref}`;
export const getCachedVerse = (ref: string, t: string) => db().verses.get(verseKey(ref, t));
export const cacheVerse = (ref: string, translation: string, text: string) =>
  db().verses.put({ key: verseKey(ref, translation), ref, translation, text, fetchedAt: Date.now() });

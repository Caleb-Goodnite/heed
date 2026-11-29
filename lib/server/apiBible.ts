import "server-only";
import { apiIds, formatRef, type VerseRef } from "@/lib/bible/parse";
import { TRANSLATIONS, type TranslationId } from "@/lib/bible/translations";

const BASE = "https://rest.api.bible/v1";
const MONTH = 60 * 60 * 24 * 30;

export class BibleError extends Error {
  constructor(public code: "unconfigured" | "not_found" | "upstream") { super(code); }
}

/** Exact verse text from API.Bible. Uses Next's data cache, so repeat lookups don't hit the API. */
export async function fetchVerse(ref: VerseRef, t: TranslationId): Promise<{ ref: string; text: string; translation: string; copyright?: string }> {
  const key = process.env.API_BIBLE_KEY;
  const bibleId = process.env[TRANSLATIONS.find((x) => x.id === t)!.env];
  if (!key || !bibleId) throw new BibleError("unconfigured");
  const { kind, ids } = apiIds(ref);
  const q = "content-type=text&include-notes=false&include-titles=false&include-chapter-numbers=false&include-verse-numbers=true&include-verse-spans=false";
  const parts = await Promise.all(
    ids.map(async (id) => {
      const res = await fetch(`${BASE}/bibles/${bibleId}/${kind === "chapter" ? "chapters" : "passages"}/${id}?${q}`, {
        headers: { "api-key": key },
        next: { revalidate: MONTH },
      });
      if (res.status === 404 || res.status === 400) throw new BibleError("not_found");
      if (!res.ok) throw new BibleError("upstream");
      const { data } = (await res.json()) as { data: { content: string; copyright?: string } };
      return data;
    }),
  );
  const text = parts.map((p) => tidy(p.content)).join("\n\n");
  return { ref: formatRef(ref), text, translation: t, copyright: parts[0]?.copyright?.trim() };
}

// API.Bible text output marks verses as "[16] For God so loved…"; keep numbers, normalise spacing.
const tidy = (s: string) => s.replace(/\[(\d+)\]\s*/g, "$1 ").replace(/\s+/g, " ").trim();

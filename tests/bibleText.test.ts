import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { cleanVerse, fetchVerse, slug } from "@/lib/server/bibleText";
import { parseRef } from "@/lib/bible/parse";

describe("cleanVerse", () => {
  it("cuts KJV notes that trail the verse", () => {
    expect(cleanVerse("He maketh me to lie down in green pastures: he leadeth me beside the still waters.23.2 green…: Heb. pastures of tender grass23.2 still…: Heb. waters of quietness", 23, 2)).toBe(
      "He maketh me to lie down in green pastures: he leadeth me beside the still waters.",
    );
  });
  it("drops the paragraph mark", () => {
    expect(cleanVerse("¶ For God so loved the world.", 3, 16)).toBe("For God so loved the world.");
  });
  it("joins poetry lines", () => {
    expect(cleanVerse("Yahweh is my shepherd:\nI shall lack nothing.", 23, 1)).toBe("Yahweh is my shepherd: I shall lack nothing.");
  });
  it("leaves clean text and cross-references alone", () => {
    expect(cleanVerse("As in John 3:7 he said so.", 3, 3)).toBe("As in John 3:7 he said so.");
  });
});

describe("fetchVerse", () => {
  afterEach(() => vi.unstubAllGlobals());
  const rows = (ch: number, n: number) => ({ data: [...Array(n * 2)].map((_, i) => ({ verse: String((i % n) + 1), text: `c${ch}v${(i % n) + 1}` })) }); // every verse twice, like the dataset
  const calls: string[] = [];
  const stub = () => vi.stubGlobal("fetch", vi.fn(async (u: string) => {
    if (u.includes("jsdelivr")) return new Response("too big", { status: 403 });
    if (u.includes("bible-api.com")) {
      const q = decodeURIComponent(u).split("/").pop()!.split("?")[0];
      calls.push(q);
      const verses = [{ chapter: 23, verse: 1, text: "Yahweh is my shepherd:\nI shall lack nothing." }, { chapter: 23, verse: 2, text: "He makes me lie down." }];
      return Response.json({ verses: q.endsWith("-2") ? verses : verses.slice(0, 1) });
    }
    const ch = Number(/chapters\/(\d+)/.exec(u)![1]);
    return Response.json(rows(ch, 5));
  }));

  it("returns a single verse without its number, de-duplicated", async () => {
    stub();
    expect((await fetchVerse(parseRef("John 3:2")!, "KJV")).text).toBe("c3v2");
  });
  it("returns a range with verse numbers, and crosses chapters", async () => {
    stub();
    expect((await fetchVerse(parseRef("Rom 8:3-4")!, "KJV")).text).toBe("3 c8v3 4 c8v4");
    expect((await fetchVerse(parseRef("Rom 8:4-9:1")!, "KJV")).text).toBe("4 c8v4 5 c8v5\n\n1 c9v1");
  });
  it("falls back to the raw GitHub copy when jsDelivr refuses", async () => {
    stub();
    expect((await fetchVerse(parseRef("John 3:1")!, "KJV")).text).toBe("c3v1");
  });
  it("reads WEB from bible-api.com with poetry on one line", async () => {
    stub();
    expect((await fetchVerse(parseRef("Ps 23:1")!, "WEB")).text).toBe("Yahweh is my shepherd: I shall lack nothing.");
    expect((await fetchVerse(parseRef("Ps 23:1-2")!, "WEB")).text).toBe("1 Yahweh is my shepherd: I shall lack nothing. 2 He makes me lie down.");
    expect(calls).toEqual(["Psalms 23:1", "Psalms 23:1-2"]);
  });
  it("maps book folders", () => {
    expect([slug("1 Corinthians"), slug("Song of Songs"), slug("Psalms")]).toEqual(["1corinthians", "songofsolomon", "psalms"]);
  });
});

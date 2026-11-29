import { describe, expect, it } from "vitest";
import { blankNote, keyPoints, mainVerse, newestSpread, pageAt, spreadCount } from "@/lib/notes";

describe("keyPoints", () => {
  it("round-robins guided fields so Application always shows", () => {
    const n = { ...blankNote("guided"), mainPoint: "a1\na2\na3", whatStoodOut: "b1", application: "c1\nc2" };
    expect(keyPoints(n)).toEqual(["a1", "b1", "c1", "a2"]);
  });
  it("uses the first non-empty lines in free mode, skipping a repeated title", () => {
    const n = { ...blankNote("free"), title: "Grace", body: "Grace\n\n one \ntwo\nthree\nfour\nfive" };
    expect(keyPoints(n)).toEqual(["one", "two", "three", "four"]);
  });
  it("main verse prefers the passage, then the first key verse", () => {
    expect(mainVerse({ ...blankNote("guided"), keyVerses: "\nJohn 3:16\nRom 8:28" })).toBe("John 3:16");
    expect(mainVerse({ ...blankNote("guided"), passage: "Ps 23", keyVerses: "John 3:16" })).toBe("Ps 23");
  });
});

describe("pagination", () => {
  it("empty notebook: inside cover + New note page on one spread", () => {
    expect(spreadCount(0)).toBe(1);
    expect([pageAt(0, 0).kind, pageAt(1, 0).kind]).toEqual(["cover", "new"]);
    expect(newestSpread(0)).toBe(0);
  });
  it("New note on a left page gets a blank facing page", () => {
    // 3 notes: pages 1-3, New note is page 4 (left), page 5 blank
    expect(spreadCount(3)).toBe(3);
    expect([pageAt(4, 3).kind, pageAt(5, 3).kind]).toEqual(["new", "blank"]);
    expect(newestSpread(3)).toBe(1); // page 3 is on spread 1 (pages 2-3)
  });
  it("notes map to pages by creation order", () => {
    expect(pageAt(1, 2)).toEqual({ kind: "note", index: 0 });
    expect(pageAt(2, 2)).toEqual({ kind: "note", index: 1 });
    expect(pageAt(3, 2).kind).toBe("new");
  });
});

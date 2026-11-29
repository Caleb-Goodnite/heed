import { describe, expect, it } from "vitest";
import { apiIds, findRefs, formatRef, parseRef } from "@/lib/bible/parse";

const fmt = (s: string) => findRefs(s).map(formatRef);

describe("findRefs", () => {
  it.each([
    ["John 3:16", "John 3:16"],
    ["Rom 8:28-30", "Romans 8:28-30"],
    ["1 Cor 13", "1 Corinthians 13"],
    ["Ps 23", "Psalms 23"],
    ["1Cor 13:4-7", "1 Corinthians 13:4-7"],
    ["I John 1:9", "1 John 1:9"],
    ["First Corinthians 2:9", "1 Corinthians 2:9"],
    ["2 Tim. 3:16", "2 Timothy 3:16"],
    ["John 3:16-4:2", "John 3:16-4:2"],
    ["John 3-4", "John 3-4"],
    ["Gen 1.1", "Genesis 1:1"],
    ["Jude 5", "Jude 1:5"],
    ["Jude 3-4", "Jude 1:3-4"],
    ["Song of Songs 2:4", "Song of Songs 2:4"],
    ["Song of Solomon 2:4", "Song of Songs 2:4"],
    ["Phil 4:13", "Philippians 4:13"],
    ["Rev 21:1–4", "Revelation 21:1-4"],
    ["Psalm 119:105", "Psalms 119:105"],
    ["mt 5:3", "Matthew 5:3"],
    ["3 Jn 4", "3 John 1:4"],
  ])("%s", (input, expected) => {
    expect(fmt(input)).toEqual([expected]);
  });

  it("finds several refs in prose with positions", () => {
    const s = "He read John 3:16 and then Rom 8:28-30, plus Ps 23.";
    const m = findRefs(s);
    expect(m.map((x) => x.text)).toEqual(["John 3:16", "Rom 8:28-30", "Ps 23"]);
    expect(s.slice(m[1].index, m[1].index + m[1].length)).toBe("Rom 8:28-30");
  });

  it.each([
    "it is 5 o'clock",
    "I am 3 years in",
    "mark 4 things down",
    "John 22:1", // John has 21 chapters
    "Rom 8:30-28", // backwards range
    "Johnny 3:16",
    "legal 3:4",
  ])("ignores %s", (s) => {
    expect(findRefs(s)).toEqual([]);
  });

  it("strips a stray roman numeral that is not a book number", () => {
    const m = findRefs("I Mark 4:1");
    expect(m.map((x) => [formatRef(x), x.text])).toEqual([["Mark 4:1", "Mark 4:1"]]);
  });

  it("accepts lowercase chapter refs only with a book number", () => {
    expect(fmt("1 cor 13")).toEqual(["1 Corinthians 13"]);
    expect(fmt("ps 23")).toEqual([]);
  });
});

describe("apiIds", () => {
  it("builds passage and chapter ids", () => {
    expect(apiIds(parseRef("John 3:16")!)).toEqual({ kind: "passage", ids: ["JHN.3.16"] });
    expect(apiIds(parseRef("Rom 8:28-30")!)).toEqual({ kind: "passage", ids: ["ROM.8.28-ROM.8.30"] });
    expect(apiIds(parseRef("John 3:16-4:2")!)).toEqual({ kind: "passage", ids: ["JHN.3.16-JHN.4.2"] });
    expect(apiIds(parseRef("Ps 23")!)).toEqual({ kind: "chapter", ids: ["PSA.23"] });
    expect(apiIds(parseRef("John 1-9")!).ids).toEqual(["JHN.1", "JHN.2", "JHN.3"]);
  });
});

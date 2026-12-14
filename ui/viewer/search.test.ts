import { describe, expect, it } from "vitest";
import { buildPageText, countWords, findAll, rectsFor, snippet } from "./search";

const item = (str: string, x: number, y: number, w: number, extra = {}) => ({ str, transform: [12, 0, 0, 12, x, y], width: w, height: 12, ...extra });
const page = buildPageText([item("Hello ", 10, 700, 30), item("brave new", 40, 700, 45, { hasEOL: true }), { type: "beginMarkedContent" }, item("World again", 10, 680, 60)]);

describe("page text", () => {
  it("joins pieces, turns line ends into a space, skips markers", () => {
    expect(page.text).toBe("Hello brave new World again");
    expect(page.bits).toHaveLength(3);
  });
});

describe("findAll", () => {
  it("ignores capitals and extra spaces, across pieces and lines", () => {
    expect(findAll(page.text, "HELLO")).toEqual([[0, 5]]);
    expect(findAll(page.text, "new   world")).toEqual([[12, 21]]);
    expect(findAll(page.text, "  ")).toEqual([]);
    expect(findAll(page.text, "zzz")).toEqual([]);
  });
  it("finds every match and respects the limit", () => {
    expect(findAll("a b a b a", "a")).toEqual([[0, 1], [4, 5], [8, 9]]);
    expect(findAll("aaaa", "a", 2)).toHaveLength(2);
  });
  it("matches Hindi text", () => {
    expect(findAll("यह परीक्षण दस्तावेज़ है", "दस्तावेज़")).toEqual([[11, 20]]);
  });
});

describe("rectsFor", () => {
  it("highlights only the part of a piece that matched", () => {
    const r = rectsFor(page, 0, 5); // "Hello" inside the piece "Hello " (30 wide, 6 characters)
    expect(r).toHaveLength(1);
    expect(r[0]![0]).toBeCloseTo(10);
    expect(r[0]![2]).toBeCloseTo(10 + 30 * 5 / 6);
  });
  it("places the box by real letter widths when given them", () => {
    const wide = (s: string) => [...s].reduce((n, c) => n + (c === "l" ? 1 : 3), 0); // "l" is thin, everything else is wide
    const p = buildPageText([item("llll", 0, 0, 100)]);
    // characters 2..4 are two thin letters out of four: 2 of 4 thin units = half the line, same as counting letters here
    expect(rectsFor(p, 2, 4, wide)[0]![0]).toBeCloseTo(50);
    const q = buildPageText([item("mmll", 0, 0, 80)]); // two wide letters then two thin: the thin part is only 2 of 8 units
    expect(rectsFor(q, 2, 4, wide)[0]![0]).toBeCloseTo(60);
    expect(rectsFor(q, 2, 4)[0]![0]).toBeCloseTo(40); // plain letter counting would say 40
  });
  it("gives one box per piece when a match spans lines", () => {
    const r = rectsFor(page, 12, 21); // "new World" crosses two pieces on two lines
    expect(r).toHaveLength(2);
    expect(r[0]![1]).toBeGreaterThan(r[1]![1]); // the first line is higher up the page (bigger y)
  });
});

describe("snippet and countWords", () => {
  it("shows words around a match, with … where cut", () => {
    expect(snippet("one two three four five six seven", 14, 18, 8)).toBe("…o three four five si…");
  });
  it("counts words, including Hindi and mixed text", () => {
    expect(countWords("Hello brave new world")).toBe(4);
    expect(countWords("यह एक परीक्षण है")).toBe(4);
    expect(countWords("   ")).toBe(0);
  });
});

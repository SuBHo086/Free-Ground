// Find text inside a PDF: build one searchable string per page from pdf.js text pieces, find matches in it, and work
// out where each match sits on the page (so it can be highlighted). Pure functions: no screen, easy to test.

/** x1, y1, x2, y2 in PDF page units. */
export type Rect = [number, number, number, number];

export interface PageText {
  text: string; // all the page's words, lines joined by a space
  bits: { from: number; to: number; str: string; x: number; y: number; w: number; h: number }[]; // where each piece sits
}

interface Item { str?: string; hasEOL?: boolean; transform?: number[]; width?: number; height?: number }

export function buildPageText(items: readonly unknown[]): PageText {
  let text = "";
  const bits: PageText["bits"] = [];
  for (const it of items as Item[]) {
    if (typeof it.str !== "string") continue; // markers, not text
    if (it.str && it.transform) {
      const h = it.height || Math.abs(it.transform[3] ?? 0) || 10;
      bits.push({ from: text.length, to: text.length + it.str.length, str: it.str, x: it.transform[4] ?? 0, y: it.transform[5] ?? 0, w: it.width ?? 0, h });
    }
    text += it.str;
    if (it.hasEOL) text += " ";
  }
  return { text, bits };
}

/** Where is `query` in `text`? Ignores capital letters and extra spaces. At most `max` results, as [from, to) positions. */
export function findAll(text: string, query: string, max = 500): [number, number][] {
  const needle0 = query.trim().replace(/\s+/g, " ");
  if (!needle0) return [];
  let hay = text.toLowerCase(), needle = needle0.toLowerCase();
  if (hay.length !== text.length) { hay = text; needle = needle0; } // a few letters change length when lowercased: then match exactly
  const out: [number, number][] = [];
  for (let i = hay.indexOf(needle); i >= 0 && out.length < max; i = hay.indexOf(needle, i + needle.length)) out.push([i, i + needle.length]);
  return out;
}

/**
 * The boxes to highlight for characters [from, to): one per text piece the match touches.
 * `measure` gives the width of a piece of text; with it a wide letter like "m" takes more room than an "i". Without it every letter counts the same.
 */
export function rectsFor(p: PageText, from: number, to: number, measure: (s: string) => number = (s) => s.length): Rect[] {
  const out: Rect[] = [];
  for (const b of p.bits) {
    const a = Math.max(from, b.from), z = Math.min(to, b.to);
    if (a >= z) continue;
    const whole = measure(b.str) || 1;
    const at = (i: number) => (b.w * measure(b.str.slice(0, i - b.from))) / whole;
    out.push([b.x + at(a), b.y - b.h * 0.2, b.x + at(z), b.y + b.h * 0.85]);
  }
  return out;
}

/** A short piece of text around a match, to show in a list. */
export function snippet(text: string, from: number, to: number, around = 28): string {
  const s = text.slice(Math.max(0, from - around), Math.min(text.length, to + around)).replace(/\s+/g, " ").trim();
  return (from > around ? "…" : "") + s + (to + around < text.length ? "…" : "");
}

/** Count words. Uses the browser's word finder when it has one (it understands Hindi, Bengali, Chinese...). */
export function countWords(text: string): number {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment: (s: string) => Iterable<{ isWordLike?: boolean }> } }).Segmenter;
  if (Seg) {
    let n = 0;
    for (const s of new Seg(undefined, { granularity: "word" }).segment(text)) if (s.isWordLike) n++;
    return n;
  }
  return text.split(/\s+/).filter(Boolean).length;
}

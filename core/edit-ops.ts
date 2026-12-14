// The "marks" a person places on a PDF in the editor. They are plain data, so the editor can keep, move and undo them,
// and the edit-pdf tool can draw them into a new PDF without knowing anything about the screen.
//
// Positions are in PDF points (1/72 inch) on the page AS YOU SEE IT: x from the left edge, y from the TOP edge.
// Page numbers start at 1.

import { fontInfo } from "./font-list";

/** A font id from core/fonts.ts ("helvetica", "inter", "lora", ...). */
export type FontFamily = string;

interface Box { id?: string; page: number; x: number; y: number; w: number }
export type TextMark = Box & { t: "text"; text: string; size: number; color: string; font: FontFamily; bold?: boolean; italic?: boolean };
export type CoverMark = Box & { t: "cover"; h: number; color: string };
export type HighlightMark = Box & { t: "highlight"; h: number; color: string };
/**
 * Words changed in place: the old words' box (x, y, w, h) is cleared and the new text is written on the old baseline
 * ("base", from the top) in the closest font. "bg" is the paper colour used to clear it.
 */
export type ReplaceMark = Box & { t: "replace"; h: number; base: number; text: string; original: string; size: number; color: string; bg: string; pic?: boolean; font: FontFamily; bold?: boolean; italic?: boolean };
export type Mark = TextMark | CoverMark | HighlightMark | ReplaceMark;

/** Space between lines of a text box, as a multiple of the font size. The editor preview uses the same number. */
export const LINE_HEIGHT = 1.2;

/** Check marks that arrive from the screen. Returns them typed, or says in plain words what is wrong. */
export function validateMarks(raw: unknown, pageCount: number): Mark[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new Error("Nothing to change yet. Add a text box, a cover or a highlight first.");
  if (raw.length > 2000) throw new Error("That is too many changes at once (the limit is 2,000).");
  const num = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
  for (const m of raw as Record<string, unknown>[]) {
    const bad = (what: string) => new Error(`A change could not be used (${what}). Please remove it and add it again.`);
    if (!m || typeof m !== "object") throw bad("not a change");
    if (m.t !== "text" && m.t !== "cover" && m.t !== "highlight" && m.t !== "replace") throw bad("unknown kind");
    if (!Number.isInteger(m.page) || (m.page as number) < 1 || (m.page as number) > pageCount) throw bad("page number");
    if (!num(m.x, -20000, 20000) || !num(m.y, -20000, 20000) || !num(m.w, 0.1, 20000)) throw bad("position or width");
    if (typeof m.color !== "string" || !/^#[0-9a-f]{6}$/i.test(m.color)) throw bad("colour");
    if (m.t === "replace") {
      if (typeof m.text !== "string" || m.text.length > 5000 || typeof m.original !== "string") throw bad("text is too long");
      if (!num(m.size, 1, 300) || !num(m.h, 0.1, 20000) || !num(m.base, -20000, 20000)) throw bad("text size");
      if (typeof m.bg !== "string" || !/^#[0-9a-f]{6}$/i.test(m.bg)) throw bad("colour");
      if (m.pic !== undefined && typeof m.pic !== "boolean") throw bad("picture flag");
      if (typeof m.font !== "string" || !fontInfo(m.font)) throw bad("font");
    } else if (m.t === "text") {
      if (typeof m.text !== "string" || m.text.length > 5000) throw bad("text is too long");
      if (!num(m.size, 4, 300)) throw bad("text size");
      if (typeof m.font !== "string" || !fontInfo(m.font)) throw bad("font");
    } else if (!num(m.h, 0.1, 20000)) throw bad("height");
  }
  return raw as Mark[];
}

/** Break text into lines that fit `maxW`. Keeps the person's own line breaks; a single word wider than the box is cut. */
export function wrapText(text: string, maxW: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r\n?/g, "\n").split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const tryLine = line ? line + " " + word : word;
      if (measure(tryLine) <= maxW || !line) {
        line = tryLine;
        // a lone word that is still too wide: cut it into pieces that fit
        while (measure(line) > maxW && line.length > 1) {
          let n = line.length - 1;
          while (n > 1 && measure(line.slice(0, n)) > maxW) n--;
          out.push(line.slice(0, n));
          line = line.slice(n);
        }
      } else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

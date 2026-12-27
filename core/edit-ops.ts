// The "marks" a person places on a PDF in the editor. They are plain data, so the editor can keep, move and undo them,
// and the edit-pdf tool can draw them into a new PDF without knowing anything about the screen.
//
// Positions are in PDF points (1/72 inch) on the page AS YOU SEE IT: x from the left edge, y from the TOP edge.
// Page numbers start at 1.

import { fontInfo } from "./font-list";
import { SHAPES, type ShapeStyle } from "./shapes";

/** A font id from core/fonts.ts ("helvetica", "inter", "lora", ...). */
export type FontFamily = string;

interface Box { id?: string; page: number; x: number; y: number; w: number }
export type TextMark = Box & { t: "text"; text: string; size: number; color: string; font: FontFamily; bold?: boolean; italic?: boolean };
export type CoverMark = Box & { t: "cover"; h: number; color: string };
export type HighlightMark = Box & { t: "highlight"; h: number; color: string };
/** Which way changed words read, clockwise: 0 level, 90 downwards, 180 upside down, 270 upwards. */
export type Turn = 0 | 90 | 180 | 270;
/**
 * Words changed in place: the old words' box (x, y, w, h) is cleared and the new text is written on the old baseline
 * ("base", from the top; from the left when they read up or down) in the closest font. "bg" is the paper colour used to clear it.
 */
export type ReplaceMark = Box & { t: "replace"; h: number; base: number; text: string; original: string; size: number; color: string; bg: string; pic?: boolean; turn?: Turn; font: FontFamily; bold?: boolean; italic?: boolean };
/** Where the first new letter starts. */
export const startOf = (m: ReplaceMark) =>
  m.turn === 90 ? { x: m.base, y: m.y } : m.turn === 270 ? { x: m.base, y: m.y + m.h } : { x: m.turn === 180 ? m.x + m.w : m.x, y: m.base };
/** A shape or pen stroke. "fill" is "" when blank. "pts" (line, arrow, pen) are x, y pairs as parts of the box, 0 to 1. */
export type ShapeMark = Box & ShapeStyle & { t: "shape"; h: number; pts?: number[] };
export type Mark = TextMark | CoverMark | HighlightMark | ReplaceMark | ShapeMark;

/** Space between lines of a text box, as a multiple of the font size. The editor preview uses the same number. */
export const LINE_HEIGHT = 1.2;

/** Check marks that arrive from the screen. Returns them typed, or says in plain words what is wrong. */
export function validateMarks(raw: unknown, pageCount: number): Mark[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new Error("Nothing to change yet. Add a text box, a shape, a cover or a highlight first.");
  if (raw.length > 2000) throw new Error("That is too many changes at once (the limit is 2,000).");
  const num = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
  for (const m of raw as Record<string, unknown>[]) {
    const bad = (what: string) => new Error(`A change could not be used (${what}). Please remove it and add it again.`);
    if (!m || typeof m !== "object") throw bad("not a change");
    if (m.t !== "text" && m.t !== "cover" && m.t !== "highlight" && m.t !== "replace" && m.t !== "shape") throw bad("unknown kind");
    if (!Number.isInteger(m.page) || (m.page as number) < 1 || (m.page as number) > pageCount) throw bad("page number");
    if (!num(m.x, -20000, 20000) || !num(m.y, -20000, 20000) || !num(m.w, m.t === "shape" ? 0 : 0.1, 20000)) throw bad("position or width");
    if (typeof m.color !== "string" || !/^#[0-9a-f]{6}$/i.test(m.color)) throw bad("colour");
    if (m.t === "shape") {
      if (!SHAPES.includes(m.shape as never)) throw bad("unknown shape");
      if (!num(m.h, 0, 20000)) throw bad("height");
      if (!num(m.line, 0.1, 100) || !num(m.opacity, 0.01, 1) || typeof m.dash !== "boolean") throw bad("line");
      if (m.fill !== "" && (typeof m.fill !== "string" || !/^#[0-9a-f]{6}$/i.test(m.fill))) throw bad("colour");
      if (m.pts !== undefined && (!Array.isArray(m.pts) || m.pts.length < 4 || m.pts.length % 2 || m.pts.length > 40000 || !m.pts.every((v) => num(v, 0, 1)))) throw bad("drawing");
    } else if (m.t === "replace") {
      if (typeof m.text !== "string" || m.text.length > 5000 || typeof m.original !== "string") throw bad("text is too long");
      if (!num(m.size, 1, 300) || !num(m.h, 0.1, 20000) || !num(m.base, -20000, 20000)) throw bad("text size");
      if (typeof m.bg !== "string" || !/^#[0-9a-f]{6}$/i.test(m.bg)) throw bad("colour");
      if (m.pic !== undefined && typeof m.pic !== "boolean") throw bad("picture flag");
      if (m.turn !== undefined && ![0, 90, 180, 270].includes(m.turn as number)) throw bad("direction");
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

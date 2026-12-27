import type { Turn } from "./edit-ops";
import type * as MuPDF from "mupdf";

// MuPDF: the heavy PDF engine (FREE_GROUND.md 9c), used for real text editing. About 4 MB, loaded only when needed,
// and only inside a worker. Its WebAssembly file is built into the app (vite.config.ts, mupdfPlugin): no network.
// Every MuPDF object must be freed with destroy(); the engine does not clean up after itself.

let engine: Promise<typeof MuPDF> | null = null;
let lib: typeof MuPDF | null = null; // the loaded engine, for the plain (not async) helpers below

export function loadMupdf(): Promise<typeof MuPDF> {
  return (engine ??= (async () => {
    const b64 = (await import("fg-mupdf-wasm")).default;
    const bin = atob(b64);
    const packed = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) packed[i] = bin.charCodeAt(i);
    const unpacked = new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip")));
    (globalThis as Record<string, unknown>).$libmupdf_wasm_Module = { wasmBinary: new Uint8Array(await unpacked.arrayBuffer()) };
    return (lib = await import("mupdf"));
  })());
}

/** One word on a page, in PDF points from the page's top-left corner as you see it. */
export interface Word {
  text: string;
  box: [number, number, number, number]; // x0, y0, x1, y1
  turn: Turn; // which way the word reads: 0 level, 90 downwards, 180 upside down, 270 upwards
  base: number; // the line the letters sit on: from the top, or from the left when the word reads up or down
  size: number;
  color: string; // #rrggbb
  font: string; // the PDF's own font name
  bold: boolean;
  italic: boolean;
  serif: boolean;
  mono: boolean;
  bg: string; // the paper colour around it, #rrggbb
  pic: boolean; // sits on a picture (a scan): the letters are pixels, so a change must paint over them
}

const hex = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, "0");
export function colorHex(c: number[]): string {
  if (c.length === 1) return `#${hex(c[0]!).repeat(3)}`;
  if (c.length === 4) { const [C, M, Y, K] = c as [number, number, number, number]; return `#${hex((1 - C) * (1 - K))}${hex((1 - M) * (1 - K))}${hex((1 - Y) * (1 - K))}`; }
  return `#${hex(c[0] ?? 0)}${hex(c[1] ?? 0)}${hex(c[2] ?? 0)}`;
}

/** Which way letters run, or null when slanted (a slanted word's box covers its neighbours, so it cannot be changed safely). */
function turnOf(dx: number, dy: number): Turn | null {
  const [a, b] = [Math.abs(dx), Math.abs(dy)];
  if (Math.min(a, b) > 0.2 * Math.max(a, b)) return null;
  return a >= b ? (dx < 0 ? 180 : 0) : dy < 0 ? 270 : 90;
}

/** The words of one page, with where they are and how they look. Positions start at the page's visible top-left. */
export function pageWords(page: MuPDF.Page): Word[] {
  const [ox, oy] = page.getBounds();
  const words: Word[] = [];
  let cur: Word | null = null;
  const end = () => { if (cur?.text.trim()) words.push(cur); cur = null; };
  const pics: number[][] = [];
  const st = page.toStructuredText("preserve-whitespace,preserve-images");
  try {
    st.walk({
      onImageBlock: (bbox) => { pics.push(bbox); },
      beginLine: end,
      endLine: end,
      onChar(c, origin, font, size, quad, color) {
        const turn = turnOf(quad[2] - quad[0], quad[3] - quad[1]);
        if (/\s/.test(c) || turn === null) return end();
        const xs = [quad[0], quad[2], quad[4], quad[6]], ys = [quad[1], quad[3], quad[5], quad[7]];
        const b: Word["box"] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        if (!cur) {
          cur = { text: "", box: b, turn, base: origin[turn % 180 ? 0 : 1], size, color: colorHex(color as number[]), font: font.getName(), bold: font.isBold(), italic: font.isItalic(), serif: font.isSerif(), mono: font.isMono(), bg: "#ffffff", pic: false };
        }
        cur.text += c;
        cur.box = [Math.min(cur.box[0], b[0]), Math.min(cur.box[1], b[1]), Math.max(cur.box[2], b[2]), Math.max(cur.box[3], b[3])];
      },
    });
    end();
  } finally {
    st.destroy();
  }
  for (const w of words) {
    const cx = (w.box[0] + w.box[2]) / 2, cy = (w.box[1] + w.box[3]) / 2;
    w.pic = pics.some((r) => cx >= r[0]! && cx <= r[2]! && cy >= r[1]! && cy <= r[3]!);
  }
  if (words.length) paperColors(page, words);
  if (ox || oy) for (const w of words) { w.box = [w.box[0] - ox, w.box[1] - oy, w.box[2] - ox, w.box[3] - oy]; w.base -= w.turn % 180 ? ox : oy; }
  return words;
}

/** Reads the colour just outside each word's box from a picture of the page (middle value, so stray letters don't count). */
function paperColors(page: MuPDF.Page, words: Word[]) {
  const pix = page.toPixmap([1, 0, 0, 1, 0, 0], lib!.ColorSpace.DeviceRGB, false, false);
  try {
    const px = pix.getPixels(), stride = pix.getStride(), n = pix.getNumberOfComponents();
    const X = pix.getX(), Y = pix.getY(), W = pix.getWidth(), H = pix.getHeight();
    for (const w of words) {
      const pad = 1.5;
      const x0 = Math.round(w.box[0] - pad) - X, x1 = Math.round(w.box[2] + pad) - X, y0 = Math.round(w.box[1] - pad) - Y, y1 = Math.round(w.box[3] + pad) - Y;
      const ch: number[][] = [[], [], []];
      const take = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= W || y >= H) return;
        const i = y * stride + x * n;
        for (let c = 0; c < 3; c++) ch[c]!.push(px[i + c]!);
      };
      for (let x = x0; x <= x1; x++) { take(x, y0); take(x, y1); }
      for (let y = y0; y <= y1; y++) { take(x0, y); take(x1, y); }
      if (!ch[0]!.length) continue;
      const mid = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1]! / 255;
      w.bg = colorHex([mid(ch[0]!), mid(ch[1]!), mid(ch[2]!)]);
    }
  } finally {
    pix.destroy();
  }
}

/**
 * Takes the old words out of the file for good: each box gets a MuPDF redaction that removes only the text inside it
 * (pictures and lines stay). The box is trimmed a little so letters of the lines above and below are not caught.
 */
export async function removeText(data: Uint8Array, boxes: { page: number; x: number; y: number; w: number; h: number; turn?: Turn }[]): Promise<Uint8Array> {
  const mupdf = await loadMupdf();
  const d = mupdf.Document.openDocument(data, "application/pdf");
  try {
    const doc = d.asPDF();
    if (!doc) throw new Error("This file could not be opened as a PDF.");
    for (const n of [...new Set(boxes.map((b) => b.page))]) {
      const page = doc.loadPage(n - 1) as MuPDF.PDFPage; // asPDF above: every page is a PDF page
      try {
        const [ox, oy] = page.getBounds();
        for (const b of boxes.filter((b) => b.page === n)) {
          const side = (b.turn ?? 0) % 180 !== 0; // the trim goes across the letters, never off the ends of the word
          const ix = side ? b.w * 0.2 : 0.3, iy = side ? 0.3 : b.h * 0.2;
          const a = page.createAnnotation("Redact");
          a.setRect([b.x + ox + ix, b.y + oy + iy, b.x + b.w + ox - ix, b.y + b.h + oy - iy]);
          a.destroy();
        }
        page.applyRedactions(false, mupdf.PDFPage.REDACT_IMAGE_NONE, mupdf.PDFPage.REDACT_LINE_ART_NONE, mupdf.PDFPage.REDACT_TEXT_REMOVE);
      } finally {
        page.destroy();
      }
    }
    // "garbage": the page's old drawing, with the removed words in it, is otherwise left inside the file.
    const buf = doc.saveToBuffer("compress,garbage=deduplicate");
    try { return buf.asUint8Array().slice(); } finally { buf.destroy(); }
  } finally {
    d.destroy();
  }
}

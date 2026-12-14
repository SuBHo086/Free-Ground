import type * as MuPDF from "mupdf";

// MuPDF: the heavy PDF engine (FREE_GROUND.md 9c), used for real text editing. About 4 MB, loaded only when needed,
// and only inside a worker. Its WebAssembly file is built into the app (vite.config.ts, mupdfPlugin): no network.
// Every MuPDF object must be freed with destroy(); the engine does not clean up after itself.

let engine: Promise<typeof MuPDF> | null = null;

export function loadMupdf(): Promise<typeof MuPDF> {
  return (engine ??= (async () => {
    const b64 = (await import("fg-mupdf-wasm")).default;
    const bin = atob(b64);
    const packed = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) packed[i] = bin.charCodeAt(i);
    const unpacked = new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip")));
    (globalThis as Record<string, unknown>).$libmupdf_wasm_Module = { wasmBinary: new Uint8Array(await unpacked.arrayBuffer()) };
    return import("mupdf");
  })());
}

/** One word on a page, in PDF points from the page's top-left corner as you see it. */
export interface Word {
  text: string;
  box: [number, number, number, number]; // x0, y0, x1, y1
  base: number; // where the letters sit (baseline), from the top
  size: number;
  color: string; // #rrggbb
  font: string; // the PDF's own font name
  bold: boolean;
  italic: boolean;
  serif: boolean;
  mono: boolean;
}

const hex = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, "0");
export function colorHex(c: number[]): string {
  if (c.length === 1) return `#${hex(c[0]!).repeat(3)}`;
  if (c.length === 4) { const [C, M, Y, K] = c as [number, number, number, number]; return `#${hex((1 - C) * (1 - K))}${hex((1 - M) * (1 - K))}${hex((1 - Y) * (1 - K))}`; }
  return `#${hex(c[0] ?? 0)}${hex(c[1] ?? 0)}${hex(c[2] ?? 0)}`;
}

/** The words of one page, with where they are and how they look. Positions start at the page's visible top-left. */
export function pageWords(page: MuPDF.Page): Word[] {
  const [ox, oy] = page.getBounds();
  const words: Word[] = [];
  let cur: Word | null = null;
  const end = () => { if (cur?.text.trim()) words.push(cur); cur = null; };
  const st = page.toStructuredText("preserve-whitespace");
  try {
    st.walk({
      beginLine: end,
      endLine: end,
      onChar(c, origin, font, size, quad, color) {
        if (/\s/.test(c)) return end();
        const xs = [quad[0], quad[2], quad[4], quad[6]], ys = [quad[1], quad[3], quad[5], quad[7]];
        const b: Word["box"] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        if (!cur) {
          cur = { text: "", box: b, base: origin[1], size, color: colorHex(color as number[]), font: font.getName(), bold: font.isBold(), italic: font.isItalic(), serif: font.isSerif(), mono: font.isMono() };
        }
        cur.text += c;
        cur.box = [Math.min(cur.box[0], b[0]), Math.min(cur.box[1], b[1]), Math.max(cur.box[2], b[2]), Math.max(cur.box[3], b[3])];
      },
    });
    end();
  } finally {
    st.destroy();
  }
  if (ox || oy) for (const w of words) { w.box = [w.box[0] - ox, w.box[1] - oy, w.box[2] - ox, w.box[3] - oy]; w.base -= oy; }
  return words;
}

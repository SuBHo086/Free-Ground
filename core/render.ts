// Draw PDF pages as JPEG pictures INSIDE our background worker (used by Compress "Strong").
// pdf.js normally expects a visible web page; here it gets background-friendly parts instead:
// OffscreenCanvas for drawing, no SVG filters, and text drawn as shapes (no font loading).
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

class OffscreenCanvasFactory {
  create(width: number, height: number) {
    const canvas = new OffscreenCanvas(Math.max(1, width), Math.max(1, height));
    return { canvas, context: canvas.getContext("2d") };
  }
  getNoAlphaContext(canvas: OffscreenCanvas) {
    return canvas.getContext("2d", { alpha: false });
  }
  reset(cc: { canvas: OffscreenCanvas }, width: number, height: number) {
    cc.canvas.width = width;
    cc.canvas.height = height;
  }
  destroy(cc: { canvas: OffscreenCanvas | null; context: unknown }) {
    if (cc.canvas) { cc.canvas.width = 0; cc.canvas.height = 0; }
    cc.canvas = null;
    cc.context = null;
  }
}

// Filters are only for special colour effects (high-contrast mode, transfer functions). Skipping them is safe here.
class NoFilterFactory {
  addFilter() { return "none"; }
  addHCMFilter() { return "none"; }
  addAlphaFilter() { return "none"; }
  addLuminosityFilter() { return "none"; }
  addKnockoutFilter() { return "none"; }
  addHighlightHCMFilter() { return "none"; }
  addSelectionHCMFilter() { return "none"; }
  addSelectionFilter() { return "none"; }
  createSelectionStyle() { return null; }
  destroy() {}
}

// pdf.js's 14 standard fonts (Helvetica, Times... stand-ins; BSD + SIL OFL licences). Many PDFs use them without
// including them. pdf.js would download them with fetch(), which our privacy rules block, so each font is built into
// the app as its own small lazy chunk and handed over directly. Loaded only when a PDF needs that font.
// The modules come from the "fg-font:" loader in vite.config.ts. A fixed list keeps each one a separate lazy chunk.
const FONTS: Record<string, () => Promise<{ default: string }>> = {
  "FoxitDingbats.pfb": () => import("fg-font:FoxitDingbats.pfb"),
  "FoxitFixed.pfb": () => import("fg-font:FoxitFixed.pfb"),
  "FoxitFixedBold.pfb": () => import("fg-font:FoxitFixedBold.pfb"),
  "FoxitFixedBoldItalic.pfb": () => import("fg-font:FoxitFixedBoldItalic.pfb"),
  "FoxitFixedItalic.pfb": () => import("fg-font:FoxitFixedItalic.pfb"),
  "FoxitSerif.pfb": () => import("fg-font:FoxitSerif.pfb"),
  "FoxitSerifBold.pfb": () => import("fg-font:FoxitSerifBold.pfb"),
  "FoxitSerifBoldItalic.pfb": () => import("fg-font:FoxitSerifBoldItalic.pfb"),
  "FoxitSerifItalic.pfb": () => import("fg-font:FoxitSerifItalic.pfb"),
  "FoxitSymbol.pfb": () => import("fg-font:FoxitSymbol.pfb"),
  "LiberationSans-Regular.ttf": () => import("fg-font:LiberationSans-Regular.ttf"),
  "LiberationSans-Bold.ttf": () => import("fg-font:LiberationSans-Bold.ttf"),
  "LiberationSans-Italic.ttf": () => import("fg-font:LiberationSans-Italic.ttf"),
  "LiberationSans-BoldItalic.ttf": () => import("fg-font:LiberationSans-BoldItalic.ttf"),
};

class BuiltInDataFactory {
  async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const load = kind === "standardFontDataUrl" ? FONTS[filename] : undefined;
    if (!load) throw new Error(`Not built in: ${filename}`); // pdf.js then falls back to a plain font
    const bin = atob((await load()).default);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
}

export interface RenderedPage {
  data: Uint8Array; // the picture: JPEG or PNG, as asked
  width: number; // picture size in pixels
  height: number;
  reduced: boolean; // true when the page was drawn smaller than asked, to stay inside the memory limit
  widthPt: number; // page size as the reader sees it, in PDF points
  heightPt: number;
}

/** Join the pieces of a page's text. pdf.js marks the end of each line; pieces that are not text (markers) are skipped. */
export function joinText(items: readonly unknown[]): string {
  let s = "";
  for (const it of items as { str?: string; hasEOL?: boolean }[]) {
    if (typeof it.str !== "string") continue;
    s += it.str;
    if (it.hasEOL) s += "\n";
  }
  return s;
}

export interface PageRenderer {
  pageCount: number;
  info: Record<string, string>;
  render(index: number, dpi: number, quality: number, mime?: "image/jpeg" | "image/png"): Promise<RenderedPage>;
  /** The text of one page (empty for a page that is only a picture). */
  text(index: number): Promise<string>;
  close(): Promise<void>;
}

// Biggest picture we allow for one page, to stay safe on phones with little memory.
const MAX_PIXELS = 12_000_000;

/**
 * Start the pdf.js helper worker and wait until it says it is ready (pdf.js itself does not need that first message).
 * The Windows app's web view will not load a worker file from inside another worker, but it does run a tiny
 * generated script that imports the same file, so that is the second try. Returns null if neither starts.
 */
async function startHelper(): Promise<Worker | null> {
  const abs = new URL(workerUrl, self.location.href).href;
  const attempt = (url: string) => new Promise<Worker | null>((done) => {
    let w: Worker;
    try { w = new Worker(url, { type: "module" }); } catch { return done(null); }
    const timer = setTimeout(() => { w.terminate(); done(null); }, 15000);
    w.addEventListener("message", () => { clearTimeout(timer); done(w); }, { once: true });
    w.addEventListener("error", () => { clearTimeout(timer); w.terminate(); done(null); }, { once: true });
  });
  const direct = await attempt(abs);
  if (direct) return direct;
  const blob = URL.createObjectURL(new Blob([`import ${JSON.stringify(abs)};`], { type: "text/javascript" }));
  try { return await attempt(blob); } finally { URL.revokeObjectURL(blob); }
}

export async function openRenderer(data: Uint8Array): Promise<PageRenderer> {
  if (typeof OffscreenCanvas === "undefined") {
    throw new Error("This browser cannot draw pages in the background. Please use an up-to-date Chrome, Edge, Firefox or Safari.");
  }
  const pdfjs = await import("pdfjs-dist");
  // Start pdf.js's own helper worker ourselves. Left alone inside a worker, pdf.js falls back to running in this
  // same worker, where its messages mix with ours.
  const port = await startHelper();
  if (port) pdfjs.GlobalWorkerOptions.workerPort = port;
  else pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({
    data: data.slice(), // pdf.js takes ownership of what it is given
    useWasm: false,
    wasmUrl: new URL("../pdfjs/", self.location.href).href,
    disableFontFace: true, // text drawn as shapes: works without a web page, looks the same
    useSystemFonts: false,
    isOffscreenCanvasSupported: true,
    CanvasFactory: OffscreenCanvasFactory,
    FilterFactory: NoFilterFactory,
    BinaryDataFactory: BuiltInDataFactory,
    useWorkerFetch: false,
    standardFontDataUrl: "builtin:/", // any value pdf.js accepts: our factory ignores it
    enableXfa: false,
  });
  let doc;
  try {
    doc = await task.promise;
  } catch (e) {
    if (e instanceof Error && e.name === "PasswordException") throw new Error("This PDF is protected with a password. Remove the password first.");
    throw new Error("This PDF could not be read. It may be damaged.");
  }
  const meta = await doc.getMetadata().catch(() => null);
  const raw = (meta?.info ?? {}) as Record<string, unknown>;
  const info: Record<string, string> = {};
  for (const k of ["Title", "Author", "Subject", "Keywords", "Creator", "Producer"]) if (typeof raw[k] === "string" && raw[k]) info[k] = raw[k];

  return {
    pageCount: doc.numPages,
    info,
    async render(index, dpi, quality, mime = "image/jpeg") {
      const page = await doc.getPage(index + 1);
      try {
        const base = page.getViewport({ scale: 1 });
        let scale = dpi / 72;
        let reduced = false;
        if (base.width * base.height * scale * scale > MAX_PIXELS) { scale = Math.sqrt(MAX_PIXELS / (base.width * base.height)); reduced = true; }
        const vp = page.getViewport({ scale });
        const canvas = new OffscreenCanvas(Math.max(1, Math.round(vp.width)), Math.max(1, Math.round(vp.height)));
        const g = canvas.getContext("2d")!;
        g.fillStyle = "#ffffff"; // JPEG has no transparency: paper is white
        g.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({
          canvas: canvas as unknown as HTMLCanvasElement,
          canvasContext: g as unknown as CanvasRenderingContext2D,
          viewport: vp,
          annotationMode: pdfjs.AnnotationMode.ENABLE, // filled-in forms and stamps are kept in the picture
        }).promise;
        const blob = await canvas.convertToBlob({ type: mime, quality });
        const [width, height] = [canvas.width, canvas.height];
        canvas.width = 0;
        canvas.height = 0;
        return { data: new Uint8Array(await blob.arrayBuffer()), width, height, reduced, widthPt: base.width, heightPt: base.height };
      } finally {
        page.cleanup();
      }
    },
    async text(index) {
      const page = await doc.getPage(index + 1);
      try {
        return joinText((await page.getTextContent()).items);
      } finally {
        page.cleanup();
      }
    },
    close: async () => {
      await task.destroy();
      port?.terminate();
    },
  };
}

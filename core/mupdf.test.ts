import { PDFDocument, popGraphicsState, pushGraphicsState, rgb, setTextRenderingMode, StandardFonts, TextRenderingMode } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { colorHex, loadMupdf, pageWords, removeText } from "./mupdf";

async function sample() {
  const d = await PDFDocument.create();
  const page = d.addPage([400, 300]);
  const bold = await d.embedFont(StandardFonts.HelveticaBold);
  page.drawText("Hello World", { x: 50, y: 250, size: 20, font: bold, color: rgb(0.8, 0, 0) });
  // How OCR'd scans store their words: drawn invisibly (render mode 3) over the picture.
  page.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Invisible));
  page.drawText("Hidden OCR", { x: 50, y: 150, size: 12 });
  page.pushOperators(popGraphicsState());
  return d.save();
}

describe("MuPDF in the app", () => {
  it("loads the built-in engine and reads words with place, size, colour and style", async () => {
    const mupdf = await loadMupdf();
    const doc = mupdf.Document.openDocument(await sample(), "application/pdf");
    const page = doc.loadPage(0);
    try {
      const words = pageWords(page);
      expect(words.map((w) => w.text)).toEqual(["Hello", "World", "Hidden", "OCR"]);
      const hello = words[0]!;
      expect(hello.size).toBeCloseTo(20, 0);
      expect(hello.color).toBe("#cc0000");
      expect(hello.bold).toBe(true);
      expect(hello.box[0]).toBeCloseTo(50, 0); // x from the left
      expect(hello.box[3]).toBeGreaterThan(45); // y from the TOP: the word sits about 50 pt down
      expect(hello.box[3]).toBeLessThan(60);
    } finally {
      page.destroy();
      doc.destroy();
    }
  });
  it("turns any colour space into #rrggbb", () => {
    expect(colorHex([0.5])).toBe("#808080");
    expect(colorHex([0, 0, 0, 1])).toBe("#000000");
    expect(colorHex([0, 1, 0])).toBe("#00ff00");
  });
  it("tells the paper colour around a word, and whether the word sits on a picture (a scan)", async () => {
    const mupdf = await loadMupdf();
    const grey = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 20, 20], false);
    grey.clear(200);
    const png = grey.asPNG().slice();
    grey.destroy();
    const d = await PDFDocument.create();
    const p = d.addPage([400, 300]);
    p.drawRectangle({ x: 40, y: 240, width: 200, height: 40, color: rgb(1, 1, 0) });
    p.drawText("Paper", { x: 50, y: 255, size: 14 });
    p.drawImage(await d.embedPng(png), { x: 40, y: 40, width: 200, height: 100 });
    p.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Invisible));
    p.drawText("Scanned", { x: 60, y: 80, size: 14 });
    p.pushOperators(popGraphicsState());
    const doc = mupdf.Document.openDocument(await d.save(), "application/pdf");
    const page = doc.loadPage(0);
    try {
      const [paper, scanned] = pageWords(page);
      expect(paper!.bg).toBe("#ffff00");
      expect(paper!.pic).toBe(false);
      expect(scanned!.bg).toBe("#c8c8c8");
      expect(scanned!.pic).toBe(true);
    } finally {
      page.destroy();
      doc.destroy();
    }
  });
  it("takes chosen words out of the file for good and keeps the rest", async () => {
    const mupdf = await loadMupdf();
    const d = await PDFDocument.create({ updateMetadata: false });
    d.setTitle("Mine");
    const p = d.addPage([400, 300]);
    p.drawText("Alpha Beta Gamma", { x: 50, y: 250, size: 14 });
    p.drawText("Beta again below", { x: 50, y: 234, size: 14 });
    const src = await d.save();
    const read = (bytes: Uint8Array) => {
      const doc = mupdf.Document.openDocument(bytes, "application/pdf");
      const page = doc.loadPage(0);
      try { return pageWords(page); } finally { page.destroy(); doc.destroy(); }
    };
    const beta = read(src)[1]!;
    expect(beta.text).toBe("Beta");
    const [x0, y0, x1, y1] = beta.box;
    const out = await removeText(src, [{ page: 1, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }]);
    expect(read(out).map((w) => w.text).join(" ")).toBe("Alpha Gamma Beta again below");
    const back = await PDFDocument.load(out, { updateMetadata: false });
    expect(back.getTitle()).toBe("Mine");
    expect(back.getProducer()).toBeUndefined(); // no engine name stamped into the user's file
  });
});

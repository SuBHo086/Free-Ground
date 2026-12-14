import { PDFDocument, popGraphicsState, pushGraphicsState, rgb, setTextRenderingMode, StandardFonts, TextRenderingMode } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { colorHex, loadMupdf, pageWords } from "./mupdf";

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
});

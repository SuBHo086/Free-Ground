import { degrees, PDFDocument, rgb } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { validateMarks, wrapText, type Mark } from "../edit-ops";
import { SHAPES } from "../shapes";
import { loadMupdf, pageWords } from "../mupdf";
import { run } from "./edit-pdf";

const char = (s: string) => s.length; // every letter 1 wide
const call = (data: Uint8Array, marks: unknown) => run([{ name: "in.pdf", data }], { marks }, {});

async function samplePdf() {
  const d = await PDFDocument.create({ updateMetadata: false });
  d.setTitle("Keep my title");
  d.setAuthor("Me");
  d.addPage([400, 600]).drawText("Original words", { x: 40, y: 500, size: 14 });
  const turned = d.addPage([400, 600]);
  turned.setRotation(degrees(90));
  turned.drawText("Turned page", { x: 40, y: 500, size: 14 });
  return d.save();
}

describe("wrapText", () => {
  it("wraps at spaces and keeps the person's own line breaks", () => {
    expect(wrapText("aa bb cc dd", 5, char)).toEqual(["aa bb", "cc dd"]);
    expect(wrapText("one\ntwo three", 20, char)).toEqual(["one", "two three"]);
    expect(wrapText("", 10, char)).toEqual([""]);
  });
  it("cuts a word that is wider than the box", () => {
    expect(wrapText("abcdefghij", 4, char)).toEqual(["abcd", "efgh", "ij"]);
  });
  it("does not loop forever on a box narrower than one letter", () => {
    expect(wrapText("abc", 0.5, char).join("")).toBe("abc");
  });
});

describe("validateMarks", () => {
  const ok: Mark = { t: "cover", page: 1, x: 10, y: 10, w: 50, h: 20, color: "#ffffff" };
  it("accepts good marks and refuses nothing-to-do", () => {
    expect(validateMarks([ok], 2)).toHaveLength(1);
    expect(() => validateMarks([], 2)).toThrow(/Nothing to change/);
    expect(() => validateMarks(undefined, 2)).toThrow(/Nothing to change/);
  });
  it("refuses bad pages, colours, sizes and numbers", () => {
    expect(() => validateMarks([{ ...ok, page: 3 }], 2)).toThrow(/page number/);
    expect(() => validateMarks([{ ...ok, color: "red" }], 2)).toThrow(/colour/);
    expect(() => validateMarks([{ ...ok, w: NaN }], 2)).toThrow(/position/);
    expect(() => validateMarks([{ ...ok, h: -1 }], 2)).toThrow(/height/);
    expect(() => validateMarks([{ t: "text", page: 1, x: 0, y: 0, w: 10, color: "#000000", text: "x", size: 1, font: "helvetica" }], 2)).toThrow(/size/);
    expect(() => validateMarks([{ t: "text", page: 1, x: 0, y: 0, w: 10, color: "#000000", text: "x", size: 12, font: "comic" }], 2)).toThrow(/font/);
    expect(() => validateMarks(["nope"], 2)).toThrow(/not a change/);
  });
});

describe("edit-pdf", () => {
  const marks: Mark[] = [
    { t: "cover", page: 1, x: 36, y: 70, w: 120, h: 24, color: "#ffffff" },
    { t: "text", page: 1, x: 36, y: 72, w: 200, text: "New words here", size: 14, color: "#c0392b", font: "times", bold: true },
    { t: "highlight", page: 2, x: 30, y: 30, w: 100, h: 20, color: "#ffeb3b" },
    { t: "text", page: 2, x: 30, y: 60, w: 150, text: "On the turned page", size: 12, color: "#000000", font: "courier", italic: true },
  ];
  it("keeps the pages, the title and the author, and adds nothing of ours", async () => {
    const src = await samplePdf();
    const [out] = await call(src, marks);
    const d = await PDFDocument.load(out!.data, { updateMetadata: false });
    expect(d.getPageCount()).toBe(2);
    expect(d.getTitle()).toBe("Keep my title");
    expect(d.getAuthor()).toBe("Me");
    expect(Buffer.from(out!.data).toString("latin1")).not.toMatch(/FreeGround|Free Ground/);
    expect(out!.data.length).toBeGreaterThan(src.length);
  });
  it("works with every font style on a turned page", async () => {
    const styles = ["helvetica", "times", "courier"].flatMap((font) =>
      [{}, { bold: true }, { italic: true }, { bold: true, italic: true }].map((s) => ({ t: "text" as const, page: 2, x: 10, y: 10, w: 200, text: "Style test", size: 12, color: "#112233", font: font as "times", ...s })));
    const [out] = await call(await samplePdf(), styles);
    expect((await PDFDocument.load(out!.data)).getPageCount()).toBe(2);
  });
  it("mentions the closest font, only when text was added", async () => {
    const src = await samplePdf();
    expect((await call(src, marks))[0]!.note).toMatch(/closest font/);
    expect((await call(src, [marks[0]!]))[0]!.note).toBeUndefined();
  });
  it("saves changed words: clears the old box and writes the new text on the old baseline", async () => {
    const rep: Mark = { t: "replace", page: 1, x: 40, y: 86, w: 100, h: 18, base: 100, text: "New words", original: "Original words", size: 14, color: "#000000", bg: "#ffffff", font: "helvetica" };
    const out = await call(await samplePdf(), [rep]);
    const back = await PDFDocument.load(out[0]!.data);
    expect(back.getPageCount()).toBe(2);
    await expect(call(await samplePdf(), [{ ...rep, bg: "white" }])).rejects.toThrow(/colour/);
    await expect(call(await samplePdf(), [{ ...rep, text: "₹ 500" }])).rejects.toThrow(/English letters/);
  });
  it("a changed word is gone from the saved file, not just hidden, and the new word is there", async () => {
    const mupdf = await loadMupdf();
    const read = (bytes: Uint8Array) => {
      const doc = mupdf.Document.openDocument(bytes, "application/pdf");
      const page = doc.loadPage(0);
      try { return pageWords(page); } finally { page.destroy(); doc.destroy(); }
    };
    const d = await PDFDocument.create();
    d.addPage([400, 300]).drawText("Dear Sample Team", { x: 50, y: 250, size: 12 });
    const src = await d.save();
    const w = read(src)[1]!;
    const rep: Mark = { t: "replace", page: 1, x: w.box[0], y: w.box[1], w: w.box[2] - w.box[0], h: w.box[3] - w.box[1], base: w.base, text: "Delhi", original: "Sample", size: 12, color: "#000000", bg: w.bg, font: "helvetica" };
    const words = read((await call(src, [rep]))[0]!.data).map((x) => x.text);
    expect(words).not.toContain("Sample");
    expect(words).toEqual(expect.arrayContaining(["Dear", "Delhi", "Team"]));
  });
  it("takes out the whole of a sideways word, writes the new one the same way, and leaves slanted text alone", async () => {
    const mupdf = await loadMupdf();
    const read = (bytes: Uint8Array) => {
      const doc = mupdf.Document.openDocument(bytes, "application/pdf");
      const page = doc.loadPage(0);
      try { return pageWords(page); } finally { page.destroy(); doc.destroy(); }
    };
    for (const turn of [90, 180, 270] as const) {
      const d = await PDFDocument.create();
      d.addPage([400, 400]).drawText("Dear VISIBLE Team", { x: 200, y: 200, size: 12, rotate: degrees(-turn) });
      const src = await d.save(), w = read(src)[1]!;
      expect([w.text, w.turn]).toEqual(["VISIBLE", turn]);
      const rep: Mark = { t: "replace", page: 1, x: w.box[0], y: w.box[1], w: w.box[2] - w.box[0], h: w.box[3] - w.box[1], base: w.base, turn: w.turn, text: "Delhi", original: "VISIBLE", size: 12, color: "#000000", bg: w.bg, font: "helvetica" };
      const out = read((await call(src, [rep]))[0]!.data), fresh = out.find((x) => x.text === "Delhi")!;
      expect(out.map((x) => x.text).sort()).toEqual(["Dear", "Delhi", "Team"]);
      expect(fresh.turn).toBe(turn);
      expect(fresh.base).toBeCloseTo(w.base, 0);
    }
    const s = await PDFDocument.create();
    s.addPage([400, 400]).drawText("SLANTED", { x: 100, y: 100, size: 30, rotate: degrees(45) });
    expect(read(await s.save())).toEqual([]);
  });
  it("shows text written on a form box, keeps what was filled in, and leaves the other boxes fillable", async () => {
    const d = await PDFDocument.create();
    const p = d.addPage([400, 400]), form = d.getForm();
    for (const [name, y] of [["first", 300], ["second", 200]] as const) {
      const box = form.createTextField(name);
      box.setText(name.toUpperCase());
      box.addToPage(p, { x: 50, y, width: 200, height: 30, backgroundColor: rgb(0, 1, 0) });
    }
    const src = await d.save();
    const text: Mark = { t: "text", page: 1, x: 150, y: 75, w: 100, text: "HELLO", size: 12, color: "#000000", font: "helvetica" };
    const [out] = await call(src, [text]);
    const back = await PDFDocument.load(out!.data);
    expect(back.getForm().getFields().map((f) => f.getName())).toEqual(["second"]);
    expect(out!.note).toMatch(/no longer be filled/);
    const doc = (await loadMupdf()).Document.openDocument(out!.data, "application/pdf"), page = doc.loadPage(0);
    try { expect(pageWords(page).map((w) => w.text)).toEqual(expect.arrayContaining(["FIRST", "HELLO"])); } finally { page.destroy(); doc.destroy(); }
    const clear = await call(src, [{ ...text, y: 350 }]);
    expect((await PDFDocument.load(clear[0]!.data)).getForm().getFields()).toHaveLength(2);
  });
  it("draws every shape at its place, on straight and turned pages", async () => {
    const mupdf = await loadMupdf();
    const box = { t: "shape" as const, color: "#ff0000", line: 4, dash: false, fill: "", opacity: 1 };
    // Where the red pixels are, as seen on the page.
    const red = async (m: Mark) => {
      const doc = mupdf.Document.openDocument((await call(await samplePdf(), [m]))[0]!.data, "application/pdf");
      const page = doc.loadPage(m.page - 1), pix = page.toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
      try {
        const px = pix.getPixels(), w = pix.getWidth(), s = pix.getStride(), r = [1e9, 1e9, -1, -1];
        for (let i = 0; i < px.length; i += 3) if (px[i]! > 200 && px[i + 1]! < 60) { const x = ((i % s) / 3) | 0, y = (i / s) | 0; r[0] = Math.min(r[0]!, x); r[1] = Math.min(r[1]!, y); r[2] = Math.max(r[2]!, x); r[3] = Math.max(r[3]!, y); }
        return { r, w };
      } finally { pix.destroy(); page.destroy(); doc.destroy(); }
    };
    for (const page of [1, 2]) for (const shape of SHAPES) {
      const { r } = await red({ ...box, page, shape, x: 100, y: 60, w: 80, h: 40, ...(shape === "pen" ? { pts: [0, 0, 0.5, 0.5, 1, 1] } : {}) });
      const inside = r[0]! >= 90 && r[1]! >= 48 && r[2]! <= 190 && r[3]! <= 112 && r[2]! - r[0]! > 70 && r[3]! - r[1]! > 30;
      expect([shape, page, inside, r]).toEqual([shape, page, true, r]);
    }
  });
  it("refuses a broken shape", async () => {
    const ok: Mark = { t: "shape", shape: "rect", page: 1, x: 1, y: 1, w: 20, h: 0, color: "#000000", line: 2, dash: false, fill: "", opacity: 1 };
    expect(validateMarks([ok], 1)).toHaveLength(1);
    for (const bad of [{ shape: "blob" }, { line: 0 }, { opacity: 2 }, { fill: "red" }, { pts: [0, 5, 1, 1] }, { pts: [0, 0, 1] }]) expect(() => validateMarks([{ ...ok, ...bad }], 1)).toThrow(/could not be used/);
  });
  it("refuses letters the built-in fonts cannot draw, with a plain message", async () => {
    const hindi: Mark = { t: "text", page: 1, x: 10, y: 10, w: 100, text: "नमस्ते", size: 12, color: "#000000", font: "helvetica" };
    await expect(call(await samplePdf(), [hindi])).rejects.toThrow(/English letters/);
    const rupee: Mark = { ...hindi, text: "Total ₹500" };
    await expect(call(await samplePdf(), [rupee])).rejects.toThrow(/English letters/);
  });
  it("an empty text box is skipped, not an error", async () => {
    const empty: Mark = { t: "text", page: 1, x: 10, y: 10, w: 100, text: "  ", size: 12, color: "#000000", font: "helvetica" };
    expect((await call(await samplePdf(), [empty, marks[0]!]))[0]!.data.length).toBeGreaterThan(0);
  });
});

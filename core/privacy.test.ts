import { PDFDocument, PDFName, PDFRawStream, StandardFonts, decodePDFRawStream } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { eachFile } from "./batch";
import { loadMupdf, pageWords } from "./mupdf";
import { isSigned, warnSigned } from "./signed";
import type { FileOutput } from "./types";
import { run as edit } from "./tools/edit-pdf";
import { run as merge } from "./tools/merge-pdf";
import { cleanJpeg, cleanPng } from "./tools/remove-exif";
import { run as strip } from "./tools/strip-metadata";

const latin = (b: Uint8Array) => Buffer.from(b).toString("latin1");
/** Everything inside a PDF, unpacked, even objects no page uses: what a person with a PDF tool could dig out. */
async function insides(data: Uint8Array) {
  const d = await PDFDocument.load(data, { updateMetadata: false });
  let s = latin(data);
  for (const [, o] of d.context.enumerateIndirectObjects()) s += o.toString() + (o instanceof PDFRawStream ? latin(decodePDFRawStream(o).decode()) : "");
  return s.toLowerCase();
}
const holds = async (data: Uint8Array, w: string) => { const s = await insides(data); return s.includes(w.toLowerCase()) || s.includes(Buffer.from(w).toString("hex")); };
async function pdf(words: string) {
  const d = await PDFDocument.create({ updateMetadata: false });
  d.addPage([400, 300]).drawText(words, { x: 40, y: 200, size: 14, font: await d.embedFont(StandardFonts.Helvetica) });
  return d;
}

describe("what we say is removed is not left inside the file", () => {
  it("a word changed with Edit words", async () => {
    const src = await (await pdf("Dear SECRETNAME Team")).save();
    expect(await holds(src, "SECRETNAME")).toBe(true);
    const m = await loadMupdf(), o = m.Document.openDocument(src.slice(), "application/pdf"), p = o.loadPage(0);
    const w = pageWords(p).find((q) => q.text === "SECRETNAME")!;
    p.destroy(); o.destroy();
    const mark = { t: "replace", page: 1, x: w.box[0], y: w.box[1], w: w.box[2] - w.box[0], h: w.box[3] - w.box[1], base: w.base, text: "Asha", original: "SECRETNAME", size: 14, color: "#000000", bg: "#ffffff", font: "helvetica" };
    const out = (await edit([{ name: "a.pdf", data: src }], { marks: [mark] }, {}))[0]!.data;
    expect(await holds(out, "SECRETNAME")).toBe(false);
    expect(await holds(out, "Asha")).toBe(true);
  });
  it("PDF metadata: the info block and every XMP packet, also one on a page", async () => {
    const d = await pdf("Body");
    d.setAuthor("INFOSECRET");
    const xmp = (s: string) => d.context.register(d.context.flateStream(`<x:xmpmeta>${s}</x:xmpmeta>`));
    d.catalog.set(PDFName.of("Metadata"), xmp("DOCSECRET"));
    d.getPage(0).node.set(PDFName.of("Metadata"), xmp("PAGESECRET"));
    const src = await d.save();
    expect(await holds(src, "DOCSECRET")).toBe(true);
    const out = (await strip([{ name: "a.pdf", data: src }], {}, {}))[0]!.data;
    for (const s of ["INFOSECRET", "DOCSECRET", "PAGESECRET"]) expect(await holds(out, s), s).toBe(false);
    expect(await holds(out, "Body")).toBe(true);
  });
  const bytes = (...p: (number[] | string)[]) => Uint8Array.from(p.flatMap((x) => (typeof x === "string" ? [...Buffer.from(x, "latin1")] : x)));
  it("photos: a second picture after the end (motion, HDR), and phone makers' own blocks", () => {
    const seg = (m: number, s: string) => [0xff, m, 0, s.length + 2, ...Buffer.from(s, "latin1")];
    const one = (s: string) => [0xff, 0xd8, ...seg(0xe1, "Exif\0\0GPS" + s), ...seg(0xe4, "maker" + s), ...seg(0xe2, "MPF\0" + s), 0xff, 0xda, 0, 2, 7, 0xff, 0, 0xff, 0xd3, 8];
    // the first picture has two scans, like a progressive JPEG
    const src = bytes(one("FIRST"), [0xff, 0xda, 0, 2, 9, 0xff, 0xd9], one("SECOND"), [0xff, 0xd9], "ftypmp4VIDEO");
    const { data } = cleanJpeg(src);
    expect([...data]).toEqual([0xff, 0xd8, 0xff, 0xda, 0, 2, 7, 0xff, 0, 0xff, 0xd3, 8, 0xff, 0xda, 0, 2, 9, 0xff, 0xd9]);
  });
  it("PNG: apps' own blocks and anything after the end", () => {
    const ch = (t: string, b = "") => [0, 0, 0, b.length, ...Buffer.from(t + b), 0, 0, 0, 0];
    const src = bytes([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10], ch("IHDR"), ch("caBX", "WHO"), ch("tRNS", "x"), ch("IDAT", "pic"), ch("IEND"), "TRAILERSECRET");
    expect(latin(cleanPng(src).data)).toMatch(/IHDR[\s\S]*tRNS[\s\S]*IDAT[\s\S]*IEND.{4}$/s);
    expect(latin(cleanPng(src).data)).not.toMatch(/WHO|TRAILER/);
  });
});

describe("nothing is lost silently", () => {
  it("merge says that form fields and bookmarks do not come along, and stays quiet when there are none", async () => {
    const d = await pdf("Form");
    const t = d.getForm().createTextField("n"); t.addToPage(d.getPage(0), { x: 40, y: 100, width: 100, height: 20 });
    const first = d.context.register(d.context.obj({}));
    d.catalog.set(PDFName.of("Outlines"), d.context.register(d.context.obj({ First: first, Last: first })));
    const form = await d.save(), plain = await (await pdf("Plain")).save();
    const go = async (a: Uint8Array) => (await merge([{ name: "a.pdf", data: a }, { name: "b.pdf", data: plain }], {}, {}))[0]!.note;
    expect(await go(form)).toMatch(/fillable form fields and bookmarks/);
    expect(await go(plain)).toBeUndefined();
  });
  it("a signed PDF is recognised, and the warning comes only with a changed PDF", () => {
    const signed = new TextEncoder().encode("%PDF-1.7 /Type /Sig /ByteRange [0 1 2 3]");
    expect(isSigned(signed)).toBe(true);
    expect(isSigned(new TextEncoder().encode("%PDF-1.7 /Type /Page"))).toBe(false);
    const out = (o: Partial<FileOutput>): FileOutput => ({ name: "x", data: signed, mime: "application/pdf", ...o });
    const a = [out({})], b = [out({ unchanged: true })], c = [out({ mime: "text/plain" })];
    for (const x of [a, b, c]) warnSigned(["bank.pdf"], x);
    expect(a[0]!.note).toMatch(/"bank\.pdf" is digitally signed/);
    expect([b[0]!.note, c[0]!.note]).toEqual([undefined, undefined]);
  });
  it("a batch goes on without a bad file and names it; one file alone, or all bad, is an error", async () => {
    const f = (n: string) => ({ name: n, data: new Uint8Array() });
    const work = (x: { name: string }) => { if (x.name.startsWith("bad")) throw new Error("It is damaged."); };
    expect(await eachFile([f("a"), f("bad1")], {}, work)).toBe('Left out 1 file. "bad1": It is damaged.');
    expect(await eachFile([f("a"), f("b")], {}, work)).toBeUndefined();
    await expect(eachFile([f("bad1")], {}, work)).rejects.toThrow("It is damaged.");
    await expect(eachFile([f("bad1"), f("bad2")], {}, work)).rejects.toThrow(/None of these 2 files.*bad1/);
  });
  it("merge leaves out a damaged file by name, but needs two good ones", async () => {
    const good = { name: "good.pdf", data: await (await pdf("One")).save() }, bad = { name: "broken.pdf", data: new Uint8Array(4) };
    const o = (await merge([good, bad, good], {}, {}))[0]!;
    expect((await PDFDocument.load(o.data)).getPageCount()).toBe(2);
    expect(o.note).toMatch(/Left out 1 file.*"broken\.pdf"/);
    await expect(merge([good, bad], {}, {})).rejects.toThrow(/nothing to merge.*"broken\.pdf"/);
  });
});

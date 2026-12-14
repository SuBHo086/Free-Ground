import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import type { FileInput, ToolRun } from "../types";
import { parsePages, parseRangeGroups } from "../pdfutil";
import { run as split } from "./split-pdf";
import { run as extract } from "./extract-pages";
import { run as del } from "./delete-pages";
import { run as rotate } from "./rotate-pdf";
import { run as reverse } from "./reverse-pdf";
import { run as strip } from "./strip-metadata";
import { run as imgs } from "./images-to-pdf";

const ctx = {};
// Page i (1-based) is (100 + i) points wide, so a page's width tells us which page it is.
async function makePdf(n: number, name = "doc.pdf", withInfo = false): Promise<FileInput> {
  const d = await PDFDocument.create({ updateMetadata: false });
  for (let i = 1; i <= n; i++) d.addPage([100 + i, 200]);
  if (withInfo) {
    d.setTitle("Secret title");
    d.setAuthor("Some Author");
    d.setCreator("Some App");
  }
  return { name, data: await d.save() };
}
const widths = async (data: Uint8Array) => (await PDFDocument.load(data)).getPages().map((p) => p.getWidth() - 100);
const call = (r: ToolRun, f: FileInput[], o: Record<string, string> = {}) => r(f, o, ctx);

describe("page ranges", () => {
  it("parses ranges, singles and open ends", () => {
    expect(parsePages("1-3, 5, 8-", 9)).toEqual([0, 1, 2, 4, 7, 8]);
    expect(parseRangeGroups("1-2,4", 5)).toEqual([[0, 1], [3]]);
  });
  it("rejects bad input with a clear message", () => {
    expect(() => parsePages("", 5)).toThrow(/Type the pages/);
    expect(() => parsePages("abc", 5)).toThrow(/not a page or range/);
    expect(() => parsePages("0", 5)).toThrow(/not a valid range/);
    expect(() => parsePages("3-2", 5)).toThrow(/not a valid range/);
    expect(() => parsePages("2-9", 5)).toThrow(/past the last page/);
  });
});

describe("split-pdf", () => {
  it("every N pages", async () => {
    const out = await call(split, [await makePdf(5, "a.pdf")], { split: "2" });
    expect(out.map((o) => o.name)).toEqual(["a_part1.pdf", "a_part2.pdf", "a_part3.pdf"]);
    expect(await Promise.all(out.map((o) => widths(o.data)))).toEqual([[1, 2], [3, 4], [5]]);
  });
  it("by ranges", async () => {
    const out = await call(split, [await makePdf(6)], { split: "1-2, 5-" });
    expect(await Promise.all(out.map((o) => widths(o.data)))).toEqual([[1, 2], [5, 6]]);
  });
  it("refuses a split that gives one file", async () => {
    await expect(call(split, [await makePdf(3)], { split: "9" })).rejects.toThrow(/only one file/);
  });
});

describe("shared resources (split must not copy every picture into every part)", () => {
  const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64"));
  const imageCount = (d: PDFDocument) =>
    d.context.enumerateIndirectObjects().filter(([, o]) => /\/Subtype\s*\/Image/.test(String(o instanceof PDFRawStream ? o.dict : ""))).length;

  async function sharedPdf(): Promise<FileInput> {
    const d = await PDFDocument.create({ updateMetadata: false });
    const a = await d.embedPng(png);
    const b = await d.embedPng(png);
    const p1 = d.addPage([100, 100]);
    const p2 = d.addPage([100, 100]);
    p1.drawImage(a, { x: 0, y: 0, width: 10, height: 10 });
    p2.drawImage(b, { x: 0, y: 0, width: 10, height: 10 });
    // Like jsPDF and many scanners: ONE resource list naming both pictures, used by both pages.
    const shared = d.context.obj({});
    for (const p of [p1, p2]) {
      const xo = p.node.Resources()!.lookup(PDFName.of("XObject"), PDFDict);
      for (const k of xo.keys()) shared.set(k, xo.get(k)!);
    }
    const ref = d.context.register(d.context.obj({ XObject: shared }));
    p1.node.set(PDFName.of("Resources"), ref);
    p2.node.set(PDFName.of("Resources"), ref);
    return { name: "shared.pdf", data: await d.save() };
  }

  it("the test file really has both pictures on both pages", async () => {
    const f = await sharedPdf();
    const d = await PDFDocument.load(f.data);
    expect(d.getPages().map((p) => p.node.Resources()!.lookup(PDFName.of("XObject"), PDFDict).keys().length)).toEqual([2, 2]);
  });
  it("each split part keeps only the picture its page draws", async () => {
    const out = await call(split, [await sharedPdf()], { split: "1" });
    for (const o of out) {
      const d = await PDFDocument.load(o.data);
      expect(d.getPage(0).node.Resources()!.lookup(PDFName.of("XObject"), PDFDict).keys().length).toBe(1);
      expect(imageCount(d)).toBe(1);
    }
  });
  it("extract also drops pictures the kept pages do not draw", async () => {
    const [o] = await call(extract, [await sharedPdf()], { pages: "2" });
    expect(imageCount(await PDFDocument.load(o!.data))).toBe(1);
  });
});

describe("page tools", () => {
  it("extract keeps the listed order", async () => {
    const [o] = await call(extract, [await makePdf(5)], { pages: "4, 1-2" });
    expect(await widths(o!.data)).toEqual([4, 1, 2]);
  });
  it("delete removes the listed pages", async () => {
    const [o] = await call(del, [await makePdf(5)], { pages: "2, 4-5" });
    expect(await widths(o!.data)).toEqual([1, 3]);
  });
  it("delete refuses to remove everything", async () => {
    await expect(call(del, [await makePdf(2)], { pages: "1-2" })).rejects.toThrow(/every page/);
  });
  it("reverse flips the order", async () => {
    const [o] = await call(reverse, [await makePdf(3)]);
    expect(await widths(o!.data)).toEqual([3, 2, 1]);
  });
  it("rotate turns chosen pages and adds to an existing turn", async () => {
    const [o] = await call(rotate, [await makePdf(3)], { angle: "90", pages: "2" });
    const [o2] = await call(rotate, [{ name: "x.pdf", data: o!.data }], { angle: "270", pages: "" });
    const first = (await PDFDocument.load(o!.data)).getPages().map((p) => p.getRotation().angle);
    const second = (await PDFDocument.load(o2!.data)).getPages().map((p) => p.getRotation().angle);
    expect(first).toEqual([0, 90, 0]);
    expect(second).toEqual([270, 0, 270]);
  });
  it("rejects a PDF that cannot be read, naming the file", async () => {
    await expect(call(reverse, [{ name: "bad.pdf", data: new Uint8Array([1, 2, 3]) }])).rejects.toThrow(/"bad.pdf" could not be read/);
  });
});

describe("strip-metadata", () => {
  it("removes info fields, keeps the pages, adds nothing of ours", async () => {
    const [o] = await call(strip, [await makePdf(2, "m.pdf", true)]);
    const text = Buffer.from(o!.data).toString("latin1");
    expect(text).not.toMatch(/Secret title|Some Author|Some App|pdf-lib|FreeGround/i);
    const d = await PDFDocument.load(o!.data, { updateMetadata: false });
    expect(d.getPageCount()).toBe(2);
    expect(d.getTitle()).toBeUndefined();
  });
});

describe("images-to-pdf", () => {
  // 1x1 PNG
  const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64"));
  it("one page per image; fit mode uses the picture size", async () => {
    const [o] = await call(imgs, [{ name: "a.png", data: png }, { name: "b.png", data: png }], { size: "fit" });
    const d = await PDFDocument.load(o!.data);
    expect(d.getPageCount()).toBe(2);
    expect(d.getPage(0).getWidth()).toBeCloseTo(0.75);
  });
  it("A4 mode makes A4 pages", async () => {
    const [o] = await call(imgs, [{ name: "a.png", data: png }], { size: "a4" });
    const p = (await PDFDocument.load(o!.data)).getPage(0);
    expect([Math.round(p.getWidth()), Math.round(p.getHeight())]).toEqual([595, 842]);
  });
  it("rejects other file types by header, not by name", async () => {
    await expect(call(imgs, [{ name: "fake.png", data: new Uint8Array([1, 2, 3, 4]) }])).rejects.toThrow(/not a JPG or PNG/);
  });
});

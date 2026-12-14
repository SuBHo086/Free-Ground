import { degrees, PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import type { FileInput, ToolRun } from "../types";
import { visualFrame } from "../pdfutil";
import { run as numbers } from "./page-numbers";
import { run as watermark } from "./watermark-pdf";
import { run as blanks } from "./add-blank-pages";
import { run as nup } from "./pages-per-sheet";
import { run as pageSize } from "./page-size";

async function makePdf(sizes: [number, number][], rotations: number[] = [], info = false): Promise<FileInput> {
  const d = await PDFDocument.create({ updateMetadata: false });
  sizes.forEach((s, i) => {
    const p = d.addPage(s);
    p.setRotation(degrees(rotations[i] ?? 0));
    p.drawText(`P${i + 1}`, { x: 20, y: 20, size: 12 });
  });
  if (info) d.setTitle("Keep me");
  return { name: "in.pdf", data: await d.save() };
}
const call = (r: ToolRun, f: FileInput, o: Record<string, string> = {}) => r([f], o, {}).then((x) => x[0]!.data);
const load = (d: Uint8Array) => PDFDocument.load(d, { updateMetadata: false });
const A4: [number, number] = [595, 842];

describe("visualFrame (where things go on turned pages)", () => {
  it("maps the visible bottom-left to the right stored corner for every turn", async () => {
    const d = await PDFDocument.create();
    const p = d.addPage([200, 100]);
    for (const [r, expected, vw] of [[0, { x: 0, y: 0 }, 200], [90, { x: 200, y: 0 }, 100], [180, { x: 200, y: 100 }, 200], [270, { x: 0, y: 100 }, 100]] as const) {
      p.setRotation(degrees(r));
      const f = visualFrame(p);
      expect(f.at(0, 0)).toEqual(expected);
      expect(f.width).toBe(vw);
    }
  });
});

describe("page-numbers", () => {
  it("numbers every page, keeps the user's metadata, adds none of ours", async () => {
    const out = await call(numbers, await makePdf([A4, A4, A4], [], true), { style: "of", start: "1" });
    const text = Buffer.from(out).toString("latin1");
    expect((await load(out)).getPageCount()).toBe(3);
    expect((await load(out)).getTitle()).toBe("Keep me");
    expect(text).not.toMatch(/pdf-lib|FreeGround/i);
  });
  it("rejects a start number that is not a number", async () => {
    await expect(call(numbers, await makePdf([A4]), { start: "abc" })).rejects.toThrow(/whole number/);
  });
});

describe("watermark-pdf", () => {
  it("needs text", async () => {
    await expect(call(watermark, await makePdf([A4]), { text: "" })).rejects.toThrow(/Type the watermark/);
  });
  it("explains that Hindi is not supported yet instead of crashing", async () => {
    await expect(call(watermark, await makePdf([A4]), { text: "नमूना" })).rejects.toThrow(/English letters/);
  });
  it("works on normal and turned pages", async () => {
    const out = await call(watermark, await makePdf([A4, A4], [0, 90]), { text: "DRAFT", strength: "0.2" });
    expect((await load(out)).getPageCount()).toBe(2);
  });
});

describe("add-blank-pages", () => {
  it("end, start and between", async () => {
    const f = await makePdf([[100, 100], [200, 200], [300, 300]]);
    const widths = async (o: Record<string, string>) => (await load(await call(blanks, f, o))).getPages().map((p) => p.getWidth());
    expect(await widths({ where: "end" })).toEqual([100, 200, 300, 300]);
    expect(await widths({ where: "start" })).toEqual([100, 100, 200, 300]);
    expect(await widths({ where: "between" })).toEqual([100, 100, 200, 200, 300]);
  });
});

describe("pages-per-sheet", () => {
  it("2 per sheet: 5 pages -> 3 landscape A4 sheets", async () => {
    const d = await load(await call(nup, await makePdf([A4, A4, A4, A4, A4]), { per: "2" }));
    expect(d.getPageCount()).toBe(3);
    expect(d.getPage(0).getWidth()).toBeGreaterThan(d.getPage(0).getHeight());
  });
  it("4 per sheet: 5 pages -> 2 portrait sheets, turned pages allowed", async () => {
    const d = await load(await call(nup, await makePdf([A4, A4, A4, A4, A4], [0, 90, 180, 270, 0]), { per: "4" }));
    expect(d.getPageCount()).toBe(2);
    expect(d.getPage(0).getHeight()).toBeGreaterThan(d.getPage(0).getWidth());
  });
});

describe("pages-per-sheet with a truly empty page", () => {
  it("leaves that cell empty instead of failing", async () => {
    const d = await PDFDocument.create({ updateMetadata: false });
    d.addPage(A4).drawText("one", { x: 20, y: 20 });
    d.addPage(A4); // no content at all
    const out = await load(await call(nup, { name: "e.pdf", data: await d.save() }, { per: "2" }));
    expect(out.getPageCount()).toBe(1);
  });
});

describe("page-size", () => {
  it("makes every page A4, keeping each page's orientation", async () => {
    const d = await load(await call(pageSize, await makePdf([[612, 792], [800, 400]]), { size: "a4" }));
    const s = d.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())]);
    expect(s).toEqual([[595, 842], [842, 595]]);
  });
});

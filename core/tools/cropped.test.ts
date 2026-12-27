import { degrees, PDFArray, PDFDict, PDFDocument, PDFName } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { visibleBox, visualFrame } from "../pdfutil";
import { run as blanks } from "./add-blank-pages";
import { run as imgs } from "./images-to-pdf";
import { run as pageSize } from "./page-size";
import { jpegOrientation } from "./remove-exif";

// A 700 x 1000 page of which only the 500 x 700 part starting at 100, 150 is visible.
async function cropped(turn = 0) {
  const d = await PDFDocument.create({ updateMetadata: false });
  const p = d.addPage([700, 1000]);
  p.drawText("hi", { x: 150, y: 200 });
  p.setCropBox(100, 150, 500, 700);
  p.setRotation(degrees(turn));
  return { d, p };
}

describe("cropped pages", () => {
  it("measures from the visible part, turned or not", async () => {
    expect(visualFrame((await cropped()).p).at(0, 0)).toEqual({ x: 100, y: 150 });
    expect(visualFrame((await cropped(90)).p)).toMatchObject({ width: 700, height: 500 });
    expect(visualFrame((await cropped(180)).p).at(0, 0)).toEqual({ x: 600, y: 850 });
  });
  it("ignores a crop box that misses the page", async () => {
    const { p } = await cropped();
    p.setCropBox(5000, 5000, 10, 10);
    expect(visibleBox(p)).toEqual({ x: 0, y: 0, width: 700, height: 1000 });
  });
  it("blank pages match the visible size", async () => {
    const [o] = await blanks([{ name: "a.pdf", data: await (await cropped()).d.save() }], { where: "end" }, {});
    expect((await PDFDocument.load(o!.data)).getPage(1).getSize()).toEqual({ width: 500, height: 700 });
  });
  it("page size scales the visible part and moves links with it", async () => {
    const { d, p } = await cropped();
    p.node.set(PDFName.of("Annots"), d.context.obj([{ Type: "Annot", Subtype: "Link", Rect: [100, 150, 600, 850] }]));
    const [o] = await pageSize([{ name: "a.pdf", data: await d.save() }], { size: "a4" }, {});
    const q = (await PDFDocument.load(o!.data)).getPage(0);
    const rect = (q.node.Annots()!.lookup(0, PDFDict)).lookup(PDFName.of("Rect"), PDFArray).asRectangle();
    const s = 595.28 / 500; // the visible 500 x 700 fills the width of A4 and is centred in its height
    expect(rect.x).toBeCloseTo(0);
    expect(rect.width).toBeCloseTo(595.28);
    expect(rect.y).toBeCloseTo((841.89 - 700 * s) / 2);
  });
});

describe("sideways phone photos", () => {
  // A real 2 x 1 pixel JPEG would need an encoder here, so only the header is read; the drawing is checked in the app.
  const tag = [0xff, 0xe1, 0, 0x22, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
  it("finds the turn after other blocks, and says 1 when there is none", () => {
    expect(jpegOrientation(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, ...tag, 0xff, 0xda, 0, 2]))).toBe(6);
    expect(jpegOrientation(Uint8Array.from([0xff, 0xd8, 0xff, 0xda, 0, 2]))).toBe(1);
    expect(jpegOrientation(Uint8Array.from([0xff, 0xd8, 0xff]))).toBe(1);
  });
  it("still refuses what is not a picture", async () => {
    await expect(imgs([{ name: "a.jpg", data: new Uint8Array([1, 2]) }], {}, {})).rejects.toThrow(/not a JPG or PNG/);
  });
});

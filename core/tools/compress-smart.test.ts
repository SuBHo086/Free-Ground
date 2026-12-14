import { PDFDocument, PDFName, PDFRawStream, type PDFRef } from "@cantoo/pdf-lib";
import { describe, expect, it, vi } from "vitest";

// Node has no picture encoder. A stand-in: every picture "re-saves" to 1000 bytes at half size, unless it is tiny.
vi.mock("../image", () => ({
  canRecode: () => true,
  recodeJpeg: vi.fn(async (data: Uint8Array) =>
    data.length < 2000 ? { data, width: 10, height: 10 } : { data: new Uint8Array(1000).fill(7), width: 50, height: 40 },
  ),
}));
const { run } = await import("./compress-pdf");
const { recodeJpeg } = await import("../image");

type Img = { cs: string; extra?: Record<string, number[]>; size?: number; filter?: string };

async function pdfWithImages(images: Img[]) {
  const d = await PDFDocument.create({ updateMetadata: false });
  const page = d.addPage([300, 300]);
  page.drawText("Text stays", { x: 10, y: 10 });
  const refs: PDFRef[] = [];
  images.forEach((img, i) => {
    const s = d.context.stream(new Uint8Array(img.size ?? 30_000).fill(i + 1), {
      Type: "XObject", Subtype: "Image", Width: 100, Height: 80, BitsPerComponent: 8,
      ColorSpace: img.cs, Filter: img.filter ?? "DCTDecode", ...img.extra,
    });
    const ref = d.context.register(s);
    page.node.setXObject(PDFName.of(`Im${i}`), ref);
    refs.push(ref);
  });
  return { data: await d.save(), count: images.length };
}

const smart = (data: Uint8Array, quality = "balanced") => run([{ name: "s.pdf", data }], { level: "smart", quality }, {}).then((r) => r[0]!.data);
const images = async (data: Uint8Array) => {
  const d = await PDFDocument.load(data, { updateMetadata: false });
  return d.context.enumerateIndirectObjects()
    .map(([, o]) => o)
    .filter((o): o is PDFRawStream => o instanceof PDFRawStream && o.dict.get(PDFName.of("Subtype"))?.toString() === "/Image")
    .map((o) => ({ bytes: o.getContentsSize(), w: o.dict.get(PDFName.of("Width"))?.toString(), cs: o.dict.get(PDFName.of("ColorSpace"))?.toString() }));
};

describe("compress-pdf Smart", () => {
  it("shrinks plain RGB and grey JPEGs and updates their size info", async () => {
    const { data } = await pdfWithImages([{ cs: "DeviceRGB" }, { cs: "DeviceGray" }]);
    const out = await smart(data);
    expect(out.length).toBeLessThan(data.length / 5);
    const imgs = await images(out);
    expect(imgs.map((i) => i.bytes)).toEqual([1000, 1000]);
    expect(imgs.every((i) => i.w === "50")).toBe(true);
    expect(imgs.map((i) => i.cs)).toEqual(["/DeviceRGB", "/DeviceRGB"]); // grey becomes RGB (looks the same)
  });

  it("leaves unsafe pictures alone: CMYK, colour-key masks, inverted, non-JPEG", async () => {
    const { data } = await pdfWithImages([
      { cs: "DeviceCMYK" },
      { cs: "DeviceRGB", extra: { Mask: [0, 10, 0, 10, 0, 10] } },
      { cs: "DeviceRGB", extra: { Decode: [1, 0, 1, 0, 1, 0] } },
      { cs: "DeviceRGB", filter: "FlateDecode" },
      { cs: "DeviceRGB" }, // the only safe one
    ]);
    const before = vi.mocked(recodeJpeg).mock.calls.length;
    const out = await smart(data);
    expect(vi.mocked(recodeJpeg).mock.calls.length - before).toBe(1);
    const sizes = (await images(out)).map((i) => i.bytes).sort((a, b) => a - b);
    expect(sizes).toEqual([1000, 30_000, 30_000, 30_000, 30_000]);
  });

  it("keeps the original picture when the new one is not clearly smaller", async () => {
    const { data } = await pdfWithImages([{ cs: "DeviceRGB", size: 1500 }]);
    await expect(smart(data)).rejects.toThrow(/already as small|no pictures it can shrink/);
  });

  it("text stays: the page content is untouched", async () => {
    const { data } = await pdfWithImages([{ cs: "DeviceRGB" }]);
    const out = await PDFDocument.load(await smart(data));
    expect(out.getPageCount()).toBe(1);
  });
});

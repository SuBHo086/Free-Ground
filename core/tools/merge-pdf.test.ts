import { PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { run } from "./merge-pdf";

const makePdf = async (pages: number, size: [number, number] = [200, 300]) => {
  const d = await PDFDocument.create({ updateMetadata: false });
  for (let i = 0; i < pages; i++) d.addPage(size);
  return d.save();
};

describe("merge-pdf", () => {
  it("merges in the given order and reports progress", async () => {
    const progress: number[] = [];
    const out = await run(
      [
        { name: "a.pdf", data: await makePdf(3, [200, 300]) },
        { name: "b.pdf", data: await makePdf(2, [500, 400]) },
      ],
      {},
      { onProgress: (f) => progress.push(f) },
    );
    const merged = await PDFDocument.load(out[0]!.data);
    expect(merged.getPageCount()).toBe(5);
    expect(merged.getPage(0).getSize()).toEqual({ width: 200, height: 300 });
    expect(merged.getPage(3).getSize()).toEqual({ width: 500, height: 400 });
    expect(progress).toEqual([0.5, 1]);
  });

  it("does not stamp our name, pdf-lib's name or a date into the file", async () => {
    const out = await run(
      [{ name: "a.pdf", data: await makePdf(1) }, { name: "b.pdf", data: await makePdf(1) }],
      {},
      {},
    );
    const text = Buffer.from(out[0]!.data).toString("latin1");
    expect(text).not.toMatch(/pdf-lib/i);
    expect(text).not.toMatch(/FreeGround|Free Ground/i);
    const merged = await PDFDocument.load(out[0]!.data, { updateMetadata: false });
    expect(merged.getProducer()).toBeUndefined();
    expect(merged.getCreator()).toBeUndefined();
    expect(merged.getCreationDate()).toBeUndefined();
  });

  it("needs at least two files", async () => {
    await expect(run([{ name: "a.pdf", data: await makePdf(1) }], {}, {})).rejects.toThrow(/at least two/);
  });

  it("names the broken file in the error", async () => {
    const bad = { name: "broken.pdf", data: new TextEncoder().encode("not a pdf") };
    await expect(run([{ name: "a.pdf", data: await makePdf(1) }, bad], {}, {})).rejects.toThrow(/"broken\.pdf"/);
  });
});

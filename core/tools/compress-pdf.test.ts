import { existsSync, readFileSync } from "node:fs";
import { PDFDocument, PDFName } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { run } from "./compress-pdf";

const call = (data: Uint8Array, o: Record<string, string> = {}) => run([{ name: "in.pdf", data }], o, {}).then((x) => x[0]!.data);

// A small PDF that carries the kinds of waste Light removes.
async function wastefulPdf() {
  const d = await PDFDocument.create({ updateMetadata: false });
  const p = d.addPage([300, 300]);
  p.drawText("Hello", { x: 20, y: 20 });
  d.setTitle("My title");
  const c = d.context;
  // hidden app editing data (like Photoshop/Illustrator), 50 KB
  const blob = c.register(c.stream(new Uint8Array(50_000).fill(65)));
  p.node.set(PDFName.of("PieceInfo"), c.obj({ Photoshop: { Private: blob } }));
  // an object nothing points to
  c.register(c.stream(new Uint8Array(20_000).fill(66)));
  // an uncompressed content stream
  const extra = c.register(c.stream("BT /F1 12 Tf 20 60 Td (" + "x".repeat(4000) + ") Tj ET"));
  p.node.addContentStream(extra);
  return d.save({ useObjectStreams: false });
}

describe("compress-pdf (Light)", () => {
  it("removes hidden data, unused objects and packs uncompressed streams", async () => {
    const input = await wastefulPdf();
    const out = await call(input);
    expect(out.length).toBeLessThan(input.length / 5);
    const d = await PDFDocument.load(out, { updateMetadata: false });
    expect(d.getPageCount()).toBe(1);
    expect(d.getPage(0).node.get(PDFName.of("PieceInfo"))).toBeUndefined();
    expect(d.getTitle()).toBe("My title"); // the user's own details stay
    expect(Buffer.from(out).toString("latin1")).not.toMatch(/pdf-lib|FreeGround/i);
  });
  it("can keep the hidden editing data", async () => {
    const out = await call(await wastefulPdf(), { hidden: "keep" });
    const d = await PDFDocument.load(out, { updateMetadata: false });
    expect(d.getPage(0).node.get(PDFName.of("PieceInfo"))).toBeDefined();
  });
  it("never returns a bigger file: says so instead", async () => {
    const d = await PDFDocument.create({ updateMetadata: false });
    d.addPage([100, 100]);
    const tight = await d.save({ useObjectStreams: true });
    await expect(call(tight)).rejects.toThrow(/already as small/);
  });
  it("does many PDFs at once; one that cannot shrink comes back as it was and the rest still go through", async () => {
    const d = await PDFDocument.create({ updateMetadata: false });
    d.addPage([100, 100]);
    const tight = await d.save({ useObjectStreams: true });
    const big = await wastefulPdf();
    const steps: number[] = [];
    const outs = await run([{ name: "a.pdf", data: big }, { name: "b.pdf", data: tight }, { name: "c.pdf", data: big }], { squeeze: "0" }, { onProgress: (p) => steps.push(p) });
    expect(outs.map((o) => o.name[0])).toEqual(["a", "b", "c"]); // same order as picked
    expect(outs).toHaveLength(3);
    expect(outs[0]!.data.length).toBeLessThan(big.length / 5);
    expect(outs[1]!.unchanged).toBe(true);
    expect(outs[2]!.data.length).toBeLessThan(big.length / 5);
    expect(steps.at(-1)).toBe(1);
    expect(steps.every((p, i) => i === 0 || p >= steps[i - 1]!)).toBe(true); // the bar only moves forward
  });
  it("in a batch, a damaged file is left out with a note; the others are still done", async () => {
    const broken = new Uint8Array([37, 80, 68, 70]);
    const outs = await run([{ name: "good.pdf", data: await wastefulPdf() }, { name: "broken.pdf", data: broken }], { squeeze: "0" }, {});
    expect(outs).toHaveLength(1);
    expect(outs[0]!.note).toMatch(/Left out 1 file\. .*broken\.pdf/);
    await expect(run([{ name: "x.pdf", data: broken }, { name: "y.pdf", data: broken }], { squeeze: "0" }, {})).rejects.toThrow(/None of these 2 files/);
  });
});

describe("compress-pdf Strong (page drawing needs a browser; checked there by hand)", () => {
  const strong = async (target: string) => call(await wastefulPdf(), { level: "strong", target });
  it("refuses a size that is not a number of KB", async () => {
    await expect(strong("abc")).rejects.toThrow(/number of KB/);
    await expect(strong("5")).rejects.toThrow(/smallest allowed is 10/);
  });
  it("says clearly when the browser cannot draw pages", async () => {
    await expect(strong("")).rejects.toThrow(/cannot draw pages/);
    await expect(strong("200 KB")).rejects.toThrow(/cannot draw pages/); // "200 KB" is accepted as 200
  });
});

const big = "test-files/real/large_200mb.pdf";
describe.skipIf(!existsSync(big))("compress-pdf on the real 200 MB file (174 MB of hidden Photoshop data)", () => {
  it("drops below 20 MB and keeps its page", async () => {
    const data = new Uint8Array(readFileSync(big));
    const out = await call(data);
    expect(out.length).toBeLessThan(20_000_000);
    expect((await PDFDocument.load(out, { updateMetadata: false })).getPageCount()).toBe(1);
  }, 120_000);
});

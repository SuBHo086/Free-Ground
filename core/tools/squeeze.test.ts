import { PDFDocument, PDFName } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { squeezeSettings } from "./compress-image";
import { run, squeezePlan } from "./compress-pdf";

describe("picture slider", () => {
  it("always means smaller: quality and size never go up as the slider moves right", () => {
    let q = Infinity, scale = Infinity;
    for (let v = 0; v <= 100; v += 5) {
      const s = squeezeSettings(v);
      expect(s.quality).toBeLessThanOrEqual(q + 1e-9);
      expect(s.scale).toBeLessThanOrEqual(scale + 1e-9);
      q = s.quality; scale = s.scale;
    }
    expect(squeezeSettings(0)).toEqual({ quality: 0.92, scale: 1 });
    expect(squeezeSettings(100).scale).toBeCloseTo(0.35);
  });
});

describe("PDF slider", () => {
  it("goes lossless, then pictures, then page pictures as it moves right", () => {
    expect(squeezePlan(0).mode).toBe("light");
    expect(squeezePlan(35).mode).toBe("smart");
    expect(squeezePlan(100).mode).toBe("strong");
    const a = squeezePlan(15), b = squeezePlan(60);
    if (a.mode === "smart" && b.mode === "smart") expect(b.maxSide).toBeLessThan(a.maxSide);
  });
  it("never goes below a readable size, even at the far right", () => {
    const p = squeezePlan(100);
    if (p.mode !== "strong") throw new Error("expected strong");
    expect(p.dpi).toBeGreaterThanOrEqual(110);
    expect(p.quality).toBeGreaterThanOrEqual(0.55);
  });
  it("on a file with nothing to shrink, returns it unchanged with a note instead of an error", async () => {
    const d = await PDFDocument.create({ updateMetadata: false });
    d.addPage([100, 100]);
    const tight = await d.save({ useObjectStreams: true });
    const out = await run([{ name: "in.pdf", data: tight }], { squeeze: "35" }, {});
    expect(out[0]!.data).toEqual(tight);
    expect(out[0]!.note).toMatch(/Nothing more to shrink/);
  });
  it("slider at the left removes the same waste as Light", async () => {
    const d = await PDFDocument.create({ updateMetadata: false });
    const p = d.addPage([200, 200]);
    const c = d.context;
    p.node.set(PDFName.of("PieceInfo"), c.obj({ A: { P: c.register(c.stream(new Uint8Array(40_000).fill(65))) } }));
    const input = await d.save({ useObjectStreams: false });
    const out = (await run([{ name: "in.pdf", data: input }], { squeeze: "0" }, {}))[0]!.data;
    expect(out.length).toBeLessThan(input.length / 4);
  });
});

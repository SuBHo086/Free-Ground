import { describe, expect, it } from "vitest";
import { fitToSize } from "./compress-image";
import { plan } from "./edit-image";

// A stand-in encoder: file size grows with quality and with the square of the scale.
const fake = (calls: number[][] = []) => async (q: number, s: number) => {
  calls.push([q, s]);
  return new Uint8Array(Math.round(1_000_000 * q * s * s));
};

describe("fitToSize (compress to a target)", () => {
  it("keeps full size and picks the highest quality that fits", async () => {
    const r = await fitToSize(fake(), 600_000);
    expect(r.reached).toBe(true);
    expect(r.scale).toBe(1);
    expect(r.data.length).toBeLessThanOrEqual(600_000);
    expect(r.quality).toBeGreaterThan(0.55); // close to the best possible (0.6)
  });
  it("shrinks the pixels only when even the lowest quality is too big", async () => {
    const r = await fitToSize(fake(), 100_000);
    expect(r.reached).toBe(true);
    expect(r.scale).toBeLessThan(1);
    expect(r.data.length).toBeLessThanOrEqual(100_000);
  });
  it("returns the smallest it found, flagged, when nothing fits", async () => {
    const r = await fitToSize(fake(), 100);
    expect(r.reached).toBe(false);
    expect(r.scale).toBe(0.2);
  });
  it("does not try more than needed when full size already fits", async () => {
    const calls: number[][] = [];
    await fitToSize(fake(calls), 900_000);
    expect(calls.length).toBeLessThanOrEqual(5);
  });
});

describe("edit-image plan (crop and resize)", () => {
  it("keeps everything when nothing is asked", () => {
    expect(plan(4000, 3000, "", "")).toEqual({ sx: 0, sy: 0, sw: 4000, sh: 3000, outW: 4000, outH: 3000 });
  });
  it("crops a landscape photo to a centred square", () => {
    expect(plan(4000, 3000, "1:1", "")).toMatchObject({ sx: 500, sy: 0, sw: 3000, sh: 3000, outW: 3000, outH: 3000 });
  });
  it("crops a portrait photo to 16:9 from the middle", () => {
    const p = plan(3000, 4000, "16:9", "");
    expect(p.sw).toBe(3000);
    expect(p.sh).toBe(1688);
    expect(p.sy).toBe(1156);
  });
  it("ID photo 35 x 45 mm is 413 x 531 px whatever the source size", () => {
    const p = plan(3000, 4000, "id35x45", "");
    expect([p.outW, p.outH]).toEqual([413, 531]);
    expect(p.sw / p.sh).toBeCloseTo(35 / 45, 2);
  });
  it("resizes by percent and by longest side, never enlarging", () => {
    expect(plan(4000, 3000, "", "p50")).toMatchObject({ outW: 2000, outH: 1500 });
    expect(plan(4000, 3000, "", "1600")).toMatchObject({ outW: 1600, outH: 1200 });
    expect(plan(800, 600, "", "2000")).toMatchObject({ outW: 800, outH: 600 });
  });
  it("crops first, then resizes the cropped part", () => {
    expect(plan(4000, 3000, "1:1", "p50")).toMatchObject({ sw: 3000, outW: 1500, outH: 1500 });
  });
});

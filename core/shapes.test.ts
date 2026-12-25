import { describe, expect, it } from "vitest";
import { boxOf, shapePath, SHAPES, thin } from "./shapes";

describe("shapes", () => {
  it("every shape draws, even with no height, and never writes a broken number", () => {
    for (const shape of SHAPES) for (const [w, h] of [[80, 50], [80, 0], [0, 0]] as const) {
      const { d, head } = shapePath({ shape, w, h, line: 3, dash: true, pts: [0, 0, 0.5, 1, 0.7, 0.2, 1, 1] });
      expect(d + (head ?? "")).toMatch(/^M[-\dMLCZ. ]+$/);
    }
  });
  it("an arrow keeps its direction and its point stays solid when dashed", () => {
    const back = shapePath({ shape: "arrow", w: 100, h: 0, line: 2, dash: true, pts: [1, 0, 0, 0] });
    expect(back.d).toBe("M100 0L0 0");
    expect(back.head).toContain("L0 0L");
    expect(shapePath({ shape: "arrow", w: 100, h: 0, line: 2 }).head).toBeUndefined();
  });
  it("a stroke fits its box and comes back at the same place", () => {
    const q = [10, 20, 30, 60, 50, 40], b = boxOf(q);
    expect(b).toMatchObject({ x: 10, y: 20, w: 40, h: 40 });
    expect(b.pts.map((v, i) => (i % 2 ? b.y + v * b.h : b.x + v * b.w))).toEqual(q);
    expect(boxOf([5, 5, 9, 5]).pts).toEqual([0, 0, 1, 0]);
  });
  it("thinning drops crowded points but keeps the first and the last", () => {
    expect(thin([0, 0, 0.5, 0, 3, 0, 3.2, 0], 2)).toEqual([0, 0, 3, 0, 3.2, 0]);
    expect(thin([4, 5], 2)).toEqual([4, 5]);
  });
});

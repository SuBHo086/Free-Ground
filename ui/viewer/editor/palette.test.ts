import { beforeEach, describe, expect, it, vi } from "vitest";
const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
const fresh = async () => { vi.resetModules(); return import("./palette"); };
const saved = () => JSON.parse(store.get("freeground.colors") ?? "[]");

describe("the palette", () => {
  beforeEach(() => store.clear());
  it("a colour takes the place of a default one and is still there after a restart, until it is changed or reset", async () => {
    let p = await fresh();
    p.setSlot(1, "#ABCDEF");
    p.setSlot(2, "#abcdef"); // already there: not twice
    p.setSlot(3, "#000000");
    p = await fresh();
    expect(saved()).toEqual(p.DEFAULTS.map((c, i) => (i === 1 ? "#abcdef" : c)));
    p.setSlot(1, "#111222");
    expect(saved()[1]).toBe("#111222");
    p.resetPalette();
    expect(saved()).toEqual(p.DEFAULTS);
  });
  it("damaged storage falls back slot by slot", async () => {
    const p = await fresh();
    expect(p.cleanPalette("nope")).toEqual(p.DEFAULTS);
    expect(p.cleanPalette(["#ABCDEF", "red", 5])).toEqual(["#abcdef", ...p.DEFAULTS.slice(1)]);
    expect(p.cleanShape({ shape: "blob", color: "red", line: 900, fill: "#ffffff" })).toEqual({ ...p.START_SHAPE, fill: "#ffffff" });
  });
  it("reads typed colours: hex, rgb and rgba", async () => {
    const { parseColor: c, rgbOf } = await fresh();
    expect(c("#1F4fbf")).toEqual({ hex: "#1f4fbf" });
    expect(c("abc")).toEqual({ hex: "#aabbcc" });
    expect(c("#1f4fbf80")).toEqual({ hex: "#1f4fbf", a: 0.5 });
    for (const t of ["rgba(31, 79, 191, 0.5)", "31,79,191,.5", "rgb(31 79 191 / 50%)"]) expect(c(t)).toEqual({ hex: "#1f4fbf", a: 0.5 });
    expect(c("rgb(0,0,0)")).toEqual({ hex: "#000000" });
    for (const t of ["", "red", "#12", "256,0,0", "1,2", "1,2,3,4", "-1,2,3", "10%,0,0", "1,2,3,0.5,6", "rgb(1,2,3", "url(x)"]) expect([t, c(t)]).toEqual([t, null]);
    expect(rgbOf("#1f4fbf")).toBe("31, 79, 191");
  });
  it("the palette has no doubles and only proper colours", async () => {
    const p = await fresh();
    expect(p.DEFAULTS).toHaveLength(24);
    expect(new Set(p.DEFAULTS).size).toBe(24);
    expect(p.DEFAULTS.every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true);
  });
});

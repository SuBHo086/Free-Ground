import { beforeEach, describe, expect, it, vi } from "vitest";

// A tiny stand-in for the browser's storage.
const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
const { addRecent, ago, clearRecent, loadRecent, setRecentEnabled } = await import("./recent");

describe("recent jobs", () => {
  beforeEach(() => store.clear());
  it("keeps names only, newest first, no repeats, at most six", () => {
    for (let i = 0; i < 8; i++) addRecent("compress-pdf", [`f${i}.pdf`], 1000 + i);
    addRecent("compress-pdf", ["f5.pdf"], 5000); // again: moves to the front, not added twice
    const r = loadRecent();
    expect(r).toHaveLength(6);
    expect(r[0]!.label).toBe("f5.pdf");
    expect(new Set(r.map((x) => x.label)).size).toBe(6);
    expect(JSON.stringify([...store.values()])).not.toMatch(/base64|data:/); // nothing but names and times
  });
  it("says how many files for a batch, and does nothing when turned off", () => {
    addRecent("convert-image", ["a.png", "b.png", "c.png"]);
    expect(loadRecent()[0]!.label).toBe("a.png and 2 more");
    setRecentEnabled(false);
    expect(loadRecent()).toEqual([]);
    addRecent("convert-image", ["x.png"]);
    setRecentEnabled(true);
    expect(loadRecent()).toEqual([]); // turning it off also cleared it, and nothing was kept meanwhile
    clearRecent();
  });
  it("describes how long ago", () => {
    const now = new Date(2026, 11, 16, 12).getTime();
    expect(ago(now - 3600_000, now)).toBe("today");
    expect(ago(now - 86400_000, now)).toBe("yesterday");
    expect(ago(now - 3 * 86400_000, now)).toBe("3 days ago");
  });
});

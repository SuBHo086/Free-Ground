import { describe, expect, it } from "vitest";
import { doneMessage } from "./resultMessage";

const out = (n: number, unchanged = false) => ({ data: new Uint8Array(n), unchanged });
describe("done message", () => {
  it("shows the size change for size tools", () => {
    expect(doneMessage({ name: "Compress PDF", livePreview: true }, 1000, [out(250)])).toBe("Done: 1000 B → 250 B (75% smaller). 1 file ready to save.");
  });
  it("just counts the files for other tools, and says so when nothing changed", () => {
    expect(doneMessage({ name: "Convert images", livePreview: false }, 1000, [out(900), out(900)])).toBe("Done. 2 files ready to save.");
    expect(doneMessage({ name: "Compress PDF", livePreview: true }, 1000, [out(1000, true)])).toMatch(/nothing to change/);
  });
  it("does not claim 'smaller' when the result is bigger", () => {
    expect(doneMessage({ name: "Compress images", livePreview: true }, 100, [out(120)])).toBe("Done: 100 B → 120 B. 1 file ready to save.");
  });
});

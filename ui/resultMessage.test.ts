import { describe, expect, it } from "vitest";
import { doneMessage, doneNotice } from "./resultMessage";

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

describe("notification for a finished job", () => {
  it("says the tool, how many files and the size change", () => {
    expect(doneNotice({ name: "Compress PDF", livePreview: true }, 1000, [out(100), out(150)])).toEqual({ title: "Your files are ready", text: "Compress PDF · 2 files\n1000 B → 250 B (75% smaller)" });
    expect(doneNotice({ name: "Merge PDF", livePreview: false }, 1000, [out(900)])).toEqual({ title: "Your file is ready", text: "Merge PDF · 1 file" });
  });
  it("never carries a file name, since it can show on a lock screen", () => {
    expect(JSON.stringify(doneNotice({ name: "Merge PDF", livePreview: false }, 9, [{ ...out(9), name: "secret.pdf" } as never]))).not.toContain("secret");
  });
});

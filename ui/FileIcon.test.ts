import { describe, expect, it } from "vitest";
import { ICON_IDS, iconIdOf } from "./FileIcon";

describe("file icons", () => {
  it("every common type has its own icon", () => {
    const names = ["a.pdf", "a.docx", "a.xlsx", "a.csv", "a.pptx", "a.txt", "a.md", "a.json", "a.xml", "a.html", "a.py", "a.epub", "a.zip", "a.jpg", "a.png", "a.svg", "a.mp3", "a.mp4", "a.bin"];
    const ids = names.map(iconIdOf);
    expect(new Set(ids).size).toBe(names.length); // no two share an icon
    for (const id of ids) expect(ICON_IDS).toContain(id);
  });
  it("jpeg is the jpg icon; an unusual picture type still gets a picture icon; no ending is unknown", () => {
    expect(iconIdOf("x.JPEG")).toBe("jpg");
    expect(iconIdOf("x.webp")).toBe("image");
    expect(iconIdOf("noending")).toBe("unknown");
  });
});

import { deleteSummary } from "./allfiles";
describe("delete summary", () => {
  it("says what was done and names each file that failed, with the reason", () => {
    expect(deleteSummary("Moved", { done: ["/a/x.pdf", "/a/y.pdf"], failed: [] })).toBe("Moved 2 files.");
    expect(deleteSummary("Moved", { done: ["/a/x.pdf"], failed: [{ path: "/a/z.pdf", reason: "It is not a file." }] })).toBe("Moved 1 file. 1 could not be done: z.pdf (It is not a file.)");
    expect(deleteSummary("Moved", { done: [], failed: [] })).toBe("Nothing was changed.");
  });
});

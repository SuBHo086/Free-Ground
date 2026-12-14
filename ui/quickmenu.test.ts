import { describe, expect, it } from "vitest";
import { menuFor } from "./quickmenu";

const labels = (n: string[]) => menuFor(n).map((m) => m.label);
describe("quick menu", () => {
  it("one PDF: plain categories, no Combine", () => {
    expect(labels(["a.pdf"])).toEqual(["Read", "Edit", "Compress", "Pages", "Convert", "More"]);
    expect(menuFor(["a.pdf"]).find((m) => m.label === "Compress")!.children!.map((c) => c.label)).toEqual(["No quality loss", "Balanced", "Smallest file", "Choose the size…"]);
  });
  it("several PDFs: Combine and Compress, no Read/Edit, no one-file tools", () => {
    expect(labels(["a.pdf", "b.pdf"])).toEqual(["Combine", "Compress"]);
  });
  it("a picture gets picture choices; WebP cannot go to PDF", () => {
    expect(labels(["p.jpg"])).toEqual(["View", "Compress", "Convert", "Resize & crop", "Remove photo data"]);
    const conv = menuFor(["p.webp"]).find((m) => m.label === "Convert")!.children!.map((c) => c.label);
    expect(conv).not.toContain("To PDF");
  });
  it("a Word file can only be read; nothing selected gives nothing", () => {
    expect(labels(["r.docx"])).toEqual(["Read"]);
    expect(menuFor([])).toEqual([]);
  });
});

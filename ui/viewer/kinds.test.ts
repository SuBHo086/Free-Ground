import { describe, expect, it } from "vitest";
import { EDITABLE, kindOf, looksLikeText } from "./kinds";

const b = (...n: number[]) => Uint8Array.from(n);
const t = (s: string) => Uint8Array.from(Buffer.from(s));

describe("kindOf", () => {
  it("trusts the header over the name", () => {
    expect(kindOf("report.txt", t("%PDF-1.7 ..."))).toBe("pdf");
    expect(kindOf("pic.dat", b(0x89, 0x50, 0x4e, 0x47, 0, 0))).toBe("image");
    expect(kindOf("photo.pdf", b(0xff, 0xd8, 0xff, 0xe0))).toBe("image");
  });
  it("reads text files by their extension", () => {
    expect(kindOf("a.md", t("# hi"))).toBe("markdown");
    expect(kindOf("a.TSV", t("a\tb"))).toBe("csv");
    expect(kindOf("a.json", t("{}"))).toBe("json");
    expect(kindOf("a.py", t("print(1)"))).toBe("code");
    expect(kindOf("notes", t("just words"))).toBe("text"); // no extension, but readable
  });
  it("tells ZIP, DOCX and XLSX apart by name (all start with PK)", () => {
    const pk = b(0x50, 0x4b, 3, 4, 0, 0);
    expect(kindOf("x.docx", pk)).toBe("docx");
    expect(kindOf("x.xlsx", pk)).toBe("xlsx");
    expect(kindOf("x.zip", pk)).toBe("zip");
    expect(kindOf("x.epub", pk)).toBe("epub");
    expect(kindOf("x.pptx", pk)).toBe("pptx");
    expect(kindOf("x.odt", pk)).toBe("unknown"); // not opened yet: said plainly, not shown as a ZIP list
    expect(kindOf("x.xls", b(0xd0, 0xcf, 0x11, 0xe0))).toBe("unknown");
    expect(kindOf("x.rtf", t("{\\rtf1 hi}"))).toBe("unknown");
    expect(kindOf("x.docx", t("not a zip"))).toBe("unknown");
  });
  it("does not open binary data as text, or a fake PDF", () => {
    expect(kindOf("a.json", b(1, 2, 0, 3))).toBe("unknown");
    expect(kindOf("a.bin", b(1, 2, 0, 3))).toBe("unknown");
    expect(kindOf("a.pdf", b(1, 2, 0, 3))).toBe("unknown");
    expect(kindOf("a.pdf", t("hello"))).toBe("text"); // a text file renamed to .pdf
    expect(kindOf("u.txt", b(0xff, 0xfe, 0x68, 0))).toBe("text"); // UTF-16
    expect(kindOf("empty", b())).toBe("unknown");
  });
  it("media is trusted by name", () => {
    expect(kindOf("s.mp3", b(0x49, 0x44, 0x33))).toBe("audio");
    expect(kindOf("m.mp4", b(0, 0, 0, 0x18))).toBe("video");
    expect(kindOf("d.svg", t("<svg/>"))).toBe("image");
  });
  it("text check", () => { expect(looksLikeText(t("héllo"))).toBe(true); expect(EDITABLE).toContain("json"); });
});

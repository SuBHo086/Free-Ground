import { describe, expect, it } from "vitest";
import { joinText } from "../render";
import { imageName } from "./pdf-to-images";
import { assembleText } from "./pdf-to-text";

describe("PDF to pictures: names", () => {
  it("pads page numbers so they sort correctly", () => {
    expect(imageName("report", 3, 120, "png")).toBe("report_page_003.png");
    expect(imageName("report", 12, 99, "jpg")).toBe("report_page_12.jpg");
    expect(imageName("a", 1, 5, "png")).toBe("a_page_1.png");
  });
});

describe("PDF to text: assembling", () => {
  it("joins the pieces of a page and ends lines where the PDF does", () => {
    expect(joinText([{ str: "Hello " }, { str: "world", hasEOL: true }, { type: "beginMarkedContent" }, { str: "Next" }])).toBe("Hello world\nNext");
  });
  it("marks pages, trims, and squeezes big gaps", () => {
    const t = assembleText([{ no: 1, text: "A\n\n\n\n\nB\n" }, { no: 2, text: "" }, { no: 5, text: "C" }], true);
    expect(t).toBe("--- Page 1 ---\nA\n\nB\n\n--- Page 2 ---\n\n\n--- Page 5 ---\nC\n");
  });
  it("can leave the page marks out", () => {
    expect(assembleText([{ no: 1, text: "A" }, { no: 2, text: "B" }], false)).toBe("A\n\nB\n");
  });
  it("keeps Hindi as it is", () => {
    expect(assembleText([{ no: 1, text: "नमस्ते दुनिया" }], false)).toBe("नमस्ते दुनिया\n");
  });
});

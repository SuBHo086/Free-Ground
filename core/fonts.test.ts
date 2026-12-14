import { PDFDocument } from "@cantoo/pdf-lib";
import { describe, expect, it } from "vitest";
import { fontFile, FONTS, styleFor } from "./font-list";
import { run } from "./tools/edit-pdf";
import { woffToSfnt } from "./woff";

describe("bundled fonts", () => {
  it("has more than 50 fonts, each with its regular file", async () => {
    expect(FONTS.length).toBeGreaterThan(50);
    for (const f of FONTS.filter((x) => !x.builtIn)) for (const s of f.styles) expect((await fontFile(f.id, s)).length, `${f.id} ${s}`).toBeGreaterThan(1000);
  });
  it("unpacks WOFF into a plain TrueType file", async () => {
    const ttf = woffToSfnt(await fontFile("inter", "r"));
    expect(new DataView(ttf.buffer).getUint32(0)).toBe(0x00010000); // TrueType signature
    expect(() => woffToSfnt(new Uint8Array(64))).toThrow(/Not a WOFF/);
  });
  it("falls back to a style the font has", () => {
    const pacifico = FONTS.find((f) => f.id === "pacifico")!;
    expect(styleFor(pacifico, true, true)).toBe("r");
    const oswald = FONTS.find((f) => f.id === "oswald")!;
    expect(styleFor(oswald, true, true)).toBe("b");
  });
  it("saves text in a bundled font inside the PDF", async () => {
    const d = await PDFDocument.create();
    d.addPage([400, 600]);
    const data = await d.save();
    const marks = [
      { t: "text", page: 1, x: 40, y: 40, w: 300, text: "Hello in Lora", size: 18, color: "#000000", font: "lora", bold: true },
      { t: "text", page: 1, x: 40, y: 100, w: 300, text: "And Pacifico", size: 18, color: "#000000", font: "pacifico", italic: true },
    ];
    const [out] = await run([{ name: "in.pdf", data }], { marks }, {});
    const text = new TextDecoder("latin1").decode(out!.data);
    expect(text).toMatch(/Lora-Bold/);
    expect(text).toMatch(/Pacifico/);
    await expect(run([{ name: "in.pdf", data }], { marks: [{ ...marks[0], font: "comic-sans" }] }, {})).rejects.toThrow(/font/);
  });
});

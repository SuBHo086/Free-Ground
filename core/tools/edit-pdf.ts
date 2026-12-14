import { BlendMode, degrees, PDFFont, rgb, StandardFonts } from "@cantoo/pdf-lib";
import { LINE_HEIGHT, validateMarks, wrapText, type FontFamily, type TextMark } from "../edit-ops";
import type { ToolRun } from "../types";
import { checkLatin, loadPdf, pdfName, visualFrame } from "../pdfutil";

// Draws the editor's marks (text boxes, cover patches, highlights) ON TOP of the pages and saves a new PDF.
// The page's own text and pictures are never changed or removed. (A cover hides what is under it from view only.)

const FONT: Record<FontFamily, [StandardFonts, StandardFonts, StandardFonts, StandardFonts]> = {
  helvetica: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  times: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  courier: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};
// Where the baseline sits inside a line box (as a fraction of the font size). Matches how a browser lays out the
// look-alike fonts (Arial, Times New Roman, Courier New) at the same line height, so the saved file matches the preview.
export const BASELINE: Record<FontFamily, number> = { helvetica: 0.95, times: 0.94, courier: 0.87 };

const colorOf = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
const fontIndex = (m: TextMark) => (m.bold && m.italic ? 3 : m.bold ? 1 : m.italic ? 2 : 0);

export const run: ToolRun = async (files, options, ctx) => {
  const input = files[0]!;
  const doc = await loadPdf(input);
  const pages = doc.getPages();
  const marks = validateMarks((options as { marks?: unknown } | null)?.marks, pages.length);

  const fonts = new Map<string, PDFFont>();
  const fontFor = async (m: TextMark) => {
    const name = FONT[m.font][fontIndex(m)];
    let f = fonts.get(name);
    if (!f) fonts.set(name, (f = await doc.embedFont(name)));
    return f;
  };

  let anyText = false;
  for (const [i, m] of marks.entries()) {
    const page = pages[m.page - 1]!;
    const f = visualFrame(page);
    const turn = degrees(f.rotate);
    if (m.t === "text") {
      if (!m.text.trim()) continue; // an empty box draws nothing
      anyText = true;
      const font = await fontFor(m);
      checkLatin(font, m.text, "A text box");
      const lines = wrapText(m.text, m.w, (s) => font.widthOfTextAtSize(s, m.size));
      const color = colorOf(m.color);
      lines.forEach((line, n) => {
        if (!line) return;
        const baselineFromTop = m.y + m.size * (LINE_HEIGHT * n + BASELINE[m.font]);
        const p = f.at(m.x, f.height - baselineFromTop);
        page.drawText(line, { x: p.x, y: p.y, size: m.size, font, color, rotate: turn });
      });
    } else {
      // The patch's bottom-left corner as seen on the page, then turned with the page.
      const p = f.at(m.x, f.height - (m.y + m.h));
      page.drawRectangle({
        x: p.x, y: p.y, width: m.w, height: m.h, color: colorOf(m.color), rotate: turn, borderWidth: 0,
        ...(m.t === "highlight" ? { opacity: 0.4, blendMode: BlendMode.Multiply } : {}), // see-through: the words stay readable
      });
    }
    ctx.onProgress?.((i + 1) / marks.length);
  }
  return [{
    name: pdfName(input.name),
    data: await doc.save(),
    mime: "application/pdf",
    note: anyText ? "Text you added uses standard fonts (Helvetica, Times or Courier), so it may look different from the original font." : undefined,
  }];
};

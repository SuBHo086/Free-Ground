import { BlendMode, degrees, LineCapStyle, LineJoinStyle, PDFFont, popGraphicsState, pushGraphicsState, rgb, setLineJoin, StandardFonts } from "@cantoo/pdf-lib";
import { LINE_HEIGHT, startOf, validateMarks, wrapText, type ReplaceMark, type TextMark } from "../edit-ops";
import { canFill, dashOf, shapePath } from "../shapes";
import { settleBoxes } from "../form";
import { fontFile, fontInfo, styleFor } from "../font-list";
import { woffToSfnt } from "../woff";
import type { ToolRun } from "../types";
import { checkLatin, loadPdf, pdfName, visualFrame } from "../pdfutil";

// Draws the editor's marks (text boxes, shapes, cover patches, highlights) ON TOP of the pages and saves a new PDF.
// A cover hides what is under it from view only. Changed words ("replace") are different: MuPDF first takes the old
// words out of the file for good, then the new words are drawn in their place.

const FONT: Record<string, [StandardFonts, StandardFonts, StandardFonts, StandardFonts]> = {
  helvetica: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  times: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  courier: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};
// Where the baseline sits inside a line box (as a fraction of the font size). Matches how a browser lays out the
// look-alike fonts (Arial, Times New Roman, Courier New) at the same line height, so the saved file matches the preview.
export const BASELINE: Record<string, number> = { helvetica: 0.95, times: 0.94, courier: 0.87 };

/**
 * For the bundled fonts the browser places the baseline from the font's own height numbers: half the spare line
 * space above, then the font's ascent. The saved text uses the same sum so it lands where the preview showed it.
 */
export const baselineOf = (ascent: number, descent: number, unitsPerEm: number) => (LINE_HEIGHT - (ascent - descent) / unitsPerEm) / 2 + ascent / unitsPerEm;

const colorOf = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
const fontIndex = (m: { bold?: boolean; italic?: boolean }) => (m.bold && m.italic ? 3 : m.bold ? 1 : m.italic ? 2 : 0);

export const run: ToolRun = async (files, options, ctx) => {
  const input = files[0]!;
  let doc = await loadPdf(input);
  const marks = validateMarks((options as { marks?: unknown } | null)?.marks, doc.getPageCount());
  const changed = marks.filter((m) => m.t === "replace");
  if (changed.length) {
    const { removeText } = await import("../mupdf"); // the heavy engine, only when words were changed
    doc = await loadPdf({ ...input, data: await removeText(input.data, changed) });
  }
  const pages = doc.getPages();

  const fonts = new Map<string, { font: PDFFont; baseline: number }>();
  let fontkitReady = false;
  const fontFor = async (m: TextMark | ReplaceMark) => {
    const info = fontInfo(m.font)!;
    if (info.builtIn) {
      const name = FONT[m.font]![fontIndex(m)]!;
      let f = fonts.get(name);
      if (!f) fonts.set(name, (f = { font: await doc.embedFont(name), baseline: BASELINE[m.font]! }));
      return f;
    }
    const style = styleFor(info, !!m.bold, !!m.italic);
    const key = `${m.font}/${style}`;
    let f = fonts.get(key);
    if (!f) {
      const fontkit = (await import("@pdf-lib/fontkit")).default; // only loaded when a bundled font is used
      if (!fontkitReady) { doc.registerFontkit(fontkit); fontkitReady = true; }
      const sfnt = woffToSfnt(await fontFile(m.font, style));
      // The whole font is embedded (about 20-60 KB): the library's "only the letters used" option breaks these files.
      const face = fontkit.create(sfnt) as unknown as { ascent: number; descent: number; unitsPerEm: number };
      f = { font: await doc.embedFont(sfnt, { subset: false }), baseline: baselineOf(face.ascent, face.descent, face.unitsPerEm) };
      fonts.set(key, f);
    }
    return f;
  };

  // How far down each mark reaches; a text box grows with its lines.
  const under = [];
  for (const m of marks) {
    const h = m.t === "text" ? wrapText(m.text, m.w, ((f) => (s: string) => f.widthOfTextAtSize(s, m.size))((await fontFor(m)).font)).length * m.size * LINE_HEIGHT : m.h;
    const page = pages[m.page - 1]!, f = visualFrame(page), a = f.at(m.x, f.height - m.y), b = f.at(m.x + m.w, f.height - m.y - h);
    under.push({ page, box: [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)] as const });
  }
  const settled = await settleBoxes(doc, under);

  let anyText = false;
  for (const [i, m] of marks.entries()) {
    const page = pages[m.page - 1]!;
    const f = visualFrame(page);
    const turn = degrees(f.rotate);
    if (m.t === "replace") {
      if (m.pic) {
        // On a scan the old letters are pixels of the picture: paint over them with the paper colour around them.
        const p = f.at(m.x, f.height - (m.y + m.h));
        page.drawRectangle({ x: p.x, y: p.y, width: m.w, height: m.h, color: colorOf(m.bg), rotate: turn, borderWidth: 0 });
      }
      if (m.text.trim()) {
        anyText = true;
        const { font } = await fontFor(m);
        checkLatin(font, m.text, "A changed word");
        const s = startOf(m), q = f.at(s.x, f.height - s.y);
        page.drawText(m.text, { x: q.x, y: q.y, size: m.size, font, color: colorOf(m.color), rotate: degrees(f.rotate - (m.turn ?? 0)) });
      }
    } else if (m.t === "text") {
      if (!m.text.trim()) continue; // an empty box draws nothing
      anyText = true;
      const { font, baseline } = await fontFor(m);
      checkLatin(font, m.text, "A text box");
      const lines = wrapText(m.text, m.w, (s) => font.widthOfTextAtSize(s, m.size));
      const color = colorOf(m.color);
      lines.forEach((line, n) => {
        if (!line) return;
        const baselineFromTop = m.y + m.size * (LINE_HEIGHT * n + baseline);
        const p = f.at(m.x, f.height - baselineFromTop);
        page.drawText(line, { x: p.x, y: p.y, size: m.size, font, color, rotate: turn });
      });
    } else if (m.t === "shape") {
      const { d, head } = shapePath(m);
      const at = f.at(m.x, f.height - m.y); // the box's top-left corner; the library draws downwards from there, like SVG
      const pen = { x: at.x, y: at.y, rotate: turn, borderColor: colorOf(m.color), borderWidth: m.line, borderOpacity: m.opacity, borderLineCap: LineCapStyle.Round };
      page.pushOperators(pushGraphicsState(), setLineJoin(LineJoinStyle.Round));
      page.drawSvgPath(d, { ...pen, ...(m.dash ? { borderDashArray: dashOf(m.line) } : {}), ...(m.fill && canFill(m.shape) ? { color: colorOf(m.fill), opacity: m.opacity } : {}) });
      if (head) page.drawSvgPath(head, pen);
      page.pushOperators(popGraphicsState());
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
    data: await doc.save({ updateFieldAppearances: false }), // a form's own look is never redrawn
    mime: "application/pdf",
    note: [
      anyText && "New text uses the closest font in the app, which may look a little different from the original.",
      settled && "The form boxes you drew on are now part of the page, so they can no longer be filled in.",
    ].filter(Boolean).join(" ") || undefined,
  }];
};

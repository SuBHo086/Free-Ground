import { degrees, rgb, StandardFonts } from "@cantoo/pdf-lib";
import type { ToolRun } from "../types";
import { loadPdf, optionText, pdfName, visualFrame } from "../pdfutil";

const MARGIN = 24;

export const run: ToolRun = async (files, options) => {
  const doc = await loadPdf(files[0]!);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const where = optionText(options, "position") || "bottom-center";
  const style = optionText(options, "style") || "n";
  const startText = optionText(options, "start") || "1";
  if (!/^\d{1,6}$/.test(startText)) throw new Error("\"Start at\" must be a whole number, like 1.");
  const start = Number(startText);
  const pages = doc.getPages();
  const total = pages.length + start - 1;

  for (const [i, page] of pages.entries()) {
    const n = start + i;
    const label = style === "page" ? `Page ${n}` : style === "of" ? `${n} / ${total}` : String(n);
    const f = visualFrame(page);
    const size = Math.min(14, Math.max(8, f.width / 45));
    const tw = font.widthOfTextAtSize(label, size);
    const vx = where.endsWith("right") ? f.width - MARGIN - tw : where.endsWith("left") ? MARGIN : (f.width - tw) / 2;
    const vy = where.startsWith("top") ? f.height - MARGIN - size : MARGIN;
    const p = f.at(vx, vy);
    page.drawText(label, { x: p.x, y: p.y, size, font, color: rgb(0.2, 0.2, 0.2), rotate: degrees(f.rotate) });
  }
  return [{ name: pdfName(files[0]!.name), data: await doc.save(), mime: "application/pdf" }];
};

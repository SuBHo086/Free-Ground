import { degrees, rgb, StandardFonts } from "@cantoo/pdf-lib";
import type { ToolRun } from "../types";
import { checkLatin, loadPdf, optionText, pdfName, visualFrame } from "../pdfutil";

// The user's OWN text, drawn on top of every page. Free Ground never adds a watermark by itself.
export const run: ToolRun = async (files, options) => {
  const text = optionText(options, "text");
  if (!text) throw new Error("Type the watermark text, for example DRAFT or COPY.");
  if (text.length > 60) throw new Error("Keep the watermark under 60 characters.");
  const doc = await loadPdf(files[0]!);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  checkLatin(font, text, "The watermark");
  const opacity = Number(optionText(options, "strength") || "0.2");
  const diagonal = optionText(options, "angle") !== "flat";

  for (const page of doc.getPages()) {
    const f = visualFrame(page);
    const a = diagonal ? Math.atan2(f.height, f.width) : 0; // corner to corner
    const room = diagonal ? Math.hypot(f.width, f.height) * 0.7 : f.width * 0.8;
    const size = Math.min(140, room / Math.max(1, font.widthOfTextAtSize(text, 1)));
    const tw = font.widthOfTextAtSize(text, size);
    // Start point so the text's middle sits on the page's middle.
    const cx = f.width / 2 - (Math.cos(a) * tw) / 2 + (Math.sin(a) * size * 0.35);
    const cy = f.height / 2 - (Math.sin(a) * tw) / 2 - (Math.cos(a) * size * 0.35);
    const p = f.at(cx, cy);
    page.drawText(text, {
      x: p.x, y: p.y, size, font, color: rgb(0.5, 0.5, 0.5), opacity,
      rotate: degrees(f.rotate + (a * 180) / Math.PI),
    });
  }
  return [{ name: pdfName(files[0]!.name), data: await doc.save(), mime: "application/pdf" }];
};

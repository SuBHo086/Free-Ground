import { concatTransformationMatrix, popGraphicsState, pushGraphicsState, type PDFImage, type PDFPage } from "@cantoo/pdf-lib";
import { eachFile } from "../batch";
import type { ToolRun } from "../types";
import { newPdf, optionText } from "../pdfutil";
import { jpegOrientation } from "./remove-exif";

const A4 = [595.28, 841.89] as const;
const MARGIN = 36;

// Only JPG and PNG for now (what the PDF library embeds). The type is read from the file header, not the name.
const kind = (d: Uint8Array) =>
  d[0] === 0xff && d[1] === 0xd8 ? "jpg" : d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47 ? "png" : null;

/** Phones store many photos sideways plus a "turn me" number (1-8). PDF ignores that number, so the turn is drawn here. */
function draw(page: PDFPage, img: PDFImage, o: number, x: number, y: number, w: number, h: number) {
  const r = x + w, t = y + h;
  const m: Record<number, [number, number, number, number, number, number]> = {
    2: [-w, 0, 0, h, r, y], 3: [-w, 0, 0, -h, r, t], 4: [w, 0, 0, -h, x, t],
    5: [0, -h, -w, 0, r, t], 6: [0, -h, w, 0, x, t], 7: [0, h, w, 0, x, y], 8: [0, h, -w, 0, r, y],
  };
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...(m[o] ?? [w, 0, 0, h, x, y])));
  page.drawImage(img, { x: 0, y: 0, width: 1, height: 1 });
  page.pushOperators(popGraphicsState());
}

export const run: ToolRun = async (files, options, ctx) => {
  const a4 = optionText(options, "size") === "a4";
  const doc = await newPdf();
  const left = await eachFile(files, ctx, async (f) => {
    const k = kind(f.data);
    if (!k) throw new Error(`"${f.name}" is not a JPG or PNG image. Other types are not supported yet.`);
    let img;
    try {
      img = k === "jpg" ? await doc.embedJpg(f.data) : await doc.embedPng(f.data);
    } catch {
      throw new Error(`"${f.name}" could not be read. It may be damaged.`);
    }
    const o = k === "jpg" ? jpegOrientation(f.data) : 1;
    const [iw, ih] = o >= 5 ? [img.height, img.width] : [img.width, img.height]; // as people see it
    if (!a4) {
      // Page = image size (96 dpi pixels -> 72 dpi points), nothing is resampled.
      const w = iw * 0.75, h = ih * 0.75;
      draw(doc.addPage([w, h]), img, o, 0, 0, w, h);
    } else {
      const [pw, ph] = iw > ih ? [A4[1], A4[0]] : A4; // landscape images get a landscape page
      const s = Math.min((pw - 2 * MARGIN) / iw, (ph - 2 * MARGIN) / ih);
      const w = iw * s, h = ih * s;
      draw(doc.addPage([pw, ph]), img, o, (pw - w) / 2, (ph - h) / 2, w, h);
    }
  });
  return [{ name: "images.pdf", data: await doc.save(), mime: "application/pdf", note: left }];
};

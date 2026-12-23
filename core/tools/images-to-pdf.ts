import { eachFile } from "../batch";
import type { ToolRun } from "../types";
import { newPdf, optionText } from "../pdfutil";

const A4 = [595.28, 841.89] as const;
const MARGIN = 36;

// Only JPG and PNG for now (what the PDF library embeds). The type is read from the file header, not the name.
const kind = (d: Uint8Array) =>
  d[0] === 0xff && d[1] === 0xd8 ? "jpg" : d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47 ? "png" : null;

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
    if (!a4) {
      // Page = image size (96 dpi pixels -> 72 dpi points), nothing is resampled.
      const w = img.width * 0.75, h = img.height * 0.75;
      doc.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
    } else {
      const [pw, ph] = img.width > img.height ? [A4[1], A4[0]] : A4; // landscape images get a landscape page
      const s = Math.min((pw - 2 * MARGIN) / img.width, (ph - 2 * MARGIN) / img.height);
      const w = img.width * s, h = img.height * s;
      doc.addPage([pw, ph]).drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    }
  });
  return [{ name: "images.pdf", data: await doc.save(), mime: "application/pdf", note: left }];
};

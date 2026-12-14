import { PDFDocument } from "@cantoo/pdf-lib";
import type { ToolRun } from "../types";

export const run: ToolRun = async (files, _options, ctx) => {
  if (files.length < 2) throw new Error("Choose at least two PDF files to merge.");

  // updateMetadata:false => we do not stamp our own (or pdf-lib's) name/date into the user's file.
  const out = await PDFDocument.create({ updateMetadata: false });
  let done = 0;
  for (const f of files) {
    let src: PDFDocument;
    try {
      src = await PDFDocument.load(f.data, { updateMetadata: false });
    } catch {
      throw new Error(`"${f.name}" could not be read. It may be damaged or password-protected.`);
    }
    const pages = await out.copyPages(src, src.getPageIndices());
    for (const p of pages) out.addPage(p);
    ctx.onProgress?.(++done / files.length);
  }
  return [{ name: "merged.pdf", data: await out.save(), mime: "application/pdf" }];
};

import type { PDFDocument } from "@cantoo/pdf-lib";
import type { FileOutput, ToolRun } from "../types";
import { addNote, eachFile } from "../batch";
import { loadPdf, lostNote, newPdf } from "../pdfutil";

export const run: ToolRun = async (files, _options, ctx) => {
  if (files.length < 2) throw new Error("Choose at least two PDF files to merge.");

  const out = await newPdf(); // carries no name or date of ours
  const used: PDFDocument[] = [];
  const left = await eachFile(files, ctx, async (f) => {
    const src = await loadPdf(f);
    for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p);
    used.push(src);
  });
  if (used.length < 2) throw new Error(`Only one of these PDFs could be read, so there is nothing to merge. ${left}`);
  const outs: FileOutput[] = [{ name: "merged.pdf", data: await out.save(), mime: "application/pdf" }];
  addNote(outs, left);
  addNote(outs, lostNote(used));
  return outs;
};

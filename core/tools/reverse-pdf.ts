import type { ToolRun } from "../types";
import { loadPdf, lostNote, newPdf, pdfName } from "../pdfutil";

export const run: ToolRun = async (files) => {
  const src = await loadPdf(files[0]!);
  const doc = await newPdf();
  for (const p of await doc.copyPages(src, src.getPageIndices().reverse())) doc.addPage(p);
  return [{ name: pdfName(files[0]!.name), data: await doc.save(), mime: "application/pdf", note: lostNote([src]) }];
};

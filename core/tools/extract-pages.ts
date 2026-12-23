import type { ToolRun } from "../types";
import { dropUnusedXObjects, loadPdf, lostNote, newPdf, optionText, parsePages, pdfName } from "../pdfutil";

// Keeps only the listed pages, in the order listed ("3, 1" puts page 3 first).
export const run: ToolRun = async (files, options) => {
  const src = await loadPdf(files[0]!);
  const pages = parsePages(optionText(options, "pages"), src.getPageCount());
  dropUnusedXObjects(src, pages);
  const doc = await newPdf();
  for (const p of await doc.copyPages(src, pages)) doc.addPage(p);
  return [{ name: pdfName(files[0]!.name), data: await doc.save(), mime: "application/pdf", note: lostNote([src]) }];
};

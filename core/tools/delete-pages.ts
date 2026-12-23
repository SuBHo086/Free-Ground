import type { ToolRun } from "../types";
import { dropUnusedXObjects, loadPdf, lostNote, newPdf, optionText, parsePages, pdfName } from "../pdfutil";

export const run: ToolRun = async (files, options) => {
  const src = await loadPdf(files[0]!);
  const total = src.getPageCount();
  const drop = new Set(parsePages(optionText(options, "pages"), total));
  const keep = src.getPageIndices().filter((i) => !drop.has(i));
  if (keep.length === 0) throw new Error("That would delete every page. Keep at least one.");
  dropUnusedXObjects(src, keep);
  const doc = await newPdf();
  for (const p of await doc.copyPages(src, keep)) doc.addPage(p);
  return [{ name: pdfName(files[0]!.name), data: await doc.save(), mime: "application/pdf", note: lostNote([src]) }];
};

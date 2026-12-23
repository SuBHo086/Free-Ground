import { PDFDict, PDFName, PDFStream } from "@cantoo/pdf-lib";
import type { ToolRun } from "../types";
import { dropUnreachable, loadPdf, pdfName } from "../pdfutil";

// Removes the document-info block (title, author, subject, keywords, creator, producer, dates) and every XMP packet
// (the document's own, and those on pages and pictures).
// NOT a full sanitize: page content, annotations, attachments and hidden data are left alone. The UI says so.
export const run: ToolRun = async (files) => {
  const doc = await loadPdf(files[0]!);
  doc.context.trailerInfo.Info = undefined;
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    const d = o instanceof PDFStream ? o.dict : o;
    if (d instanceof PDFDict) d.delete(PDFName.of("Metadata"));
  }
  dropUnreachable(doc.context); // unlinking is not enough: the details would still sit inside the file
  return [{ name: pdfName(files[0]!.name), data: await doc.save(), mime: "application/pdf" }];
};

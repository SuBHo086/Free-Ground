import { PDFName, PDFRef } from "@cantoo/pdf-lib";
import type { ToolRun } from "../types";
import { loadPdf, pdfName } from "../pdfutil";

// Removes the document-info block (title, author, subject, keywords, creator, producer, dates) and the XMP packet.
// NOT a full sanitize: page content, annotations, attachments and hidden data are left alone. The UI says so.
export const run: ToolRun = async (files) => {
  const doc = await loadPdf(files[0]!);
  const info = doc.context.trailerInfo.Info;
  if (info instanceof PDFRef) doc.context.delete(info);
  doc.context.trailerInfo.Info = undefined;
  doc.catalog.delete(PDFName.of("Metadata"));
  return [{ name: pdfName(files[0]!.name), data: await doc.save(), mime: "application/pdf" }];
};

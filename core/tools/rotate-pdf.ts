import { degrees } from "@cantoo/pdf-lib";
import type { ToolRun } from "../types";
import { loadPdf, optionText, parsePages, pdfName } from "../pdfutil";

// Turns the chosen pages (blank = all) clockwise, on top of whatever turn they already have.
export const run: ToolRun = async (files, options) => {
  const doc = await loadPdf(files[0]!);
  const angle = Number(optionText(options, "angle") || "90");
  if (![90, 180, 270].includes(angle)) throw new Error("Choose 90, 180 or 270 degrees.");
  const spec = optionText(options, "pages");
  const targets = spec ? parsePages(spec, doc.getPageCount()) : doc.getPageIndices();
  const pages = doc.getPages();
  for (const i of new Set(targets)) {
    const p = pages[i]!;
    p.setRotation(degrees((((p.getRotation().angle + angle) % 360) + 360) % 360));
  }
  return [{ name: pdfName(files[0]!.name), data: await doc.save(), mime: "application/pdf" }];
};

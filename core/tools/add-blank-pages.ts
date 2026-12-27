import type { ToolRun } from "../types";
import { loadPdf, optionText, pdfName, visibleBox } from "../pdfutil";

// Each blank page copies the size and turn of the page next to it, so printing stays consistent.
export const run: ToolRun = async (files, options) => {
  const doc = await loadPdf(files[0]!);
  const where = optionText(options, "where") || "end";
  const pages = doc.getPages();
  const blankLike = (i: number, at: number) => {
    const ref = pages[i]!;
    const { width, height } = visibleBox(ref);
    doc.insertPage(at, [width, height]).setRotation(ref.getRotation());
  };

  if (where === "start") blankLike(0, 0);
  else if (where === "end") blankLike(pages.length - 1, doc.getPageCount());
  else if (where === "between") {
    // After every page except the last (for printing notes on the back). Go from the end so positions stay right.
    for (let i = pages.length - 2; i >= 0; i--) blankLike(i, i + 1);
  } else throw new Error("Choose where to add the blank pages.");

  return [{ name: pdfName(files[0]!.name), data: await doc.save(), mime: "application/pdf" }];
};

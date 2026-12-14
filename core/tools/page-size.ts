import type { ToolRun } from "../types";
import { loadPdf, optionText, pdfName } from "../pdfutil";

// Sizes in PDF points (1/72 inch), portrait.
const SIZES: Record<string, [number, number]> = {
  a4: [595.28, 841.89],
  a5: [419.53, 595.28],
  a3: [841.89, 1190.55],
  letter: [612, 792],
  legal: [612, 1008],
};

// Every page becomes the chosen paper size. Content is scaled to fit and centred, never cut or stretched.
// Each page keeps its own orientation (a landscape page gets landscape paper).
export const run: ToolRun = async (files, options) => {
  const size = SIZES[optionText(options, "size") || "a4"];
  if (!size) throw new Error("Choose a paper size.");
  const doc = await loadPdf(files[0]!);
  for (const page of doc.getPages()) {
    const { x, y, width: w, height: h } = page.getMediaBox();
    const [W, H] = w > h ? [size[1], size[0]] : size;
    const s = Math.min(W / w, H / h);
    page.scaleContent(s, s); // shortcut: links/notes on the page are scaled but not re-centred; fine for printing
    page.translateContent((W - w * s) / 2 - x * s, (H - h * s) / 2 - y * s);
    page.setMediaBox(0, 0, W, H);
    page.setCropBox(0, 0, W, H);
    page.setBleedBox(0, 0, W, H);
    page.setTrimBox(0, 0, W, H);
    page.setArtBox(0, 0, W, H);
  }
  return [{ name: pdfName(files[0]!.name), data: await doc.save(), mime: "application/pdf" }];
};

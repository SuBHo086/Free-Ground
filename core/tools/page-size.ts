import { clip, concatTransformationMatrix, endPath, PDFArray, PDFDict, PDFName, PDFNumber, popGraphicsState, pushGraphicsState, rectangle } from "@cantoo/pdf-lib";
import type { ToolRun } from "../types";
import { loadPdf, optionText, pdfName, visibleBox } from "../pdfutil";

// Sizes in PDF points (1/72 inch), portrait.
const SIZES: Record<string, [number, number]> = {
  a4: [595.28, 841.89],
  a5: [419.53, 595.28],
  a3: [841.89, 1190.55],
  letter: [612, 792],
  legal: [612, 1008],
};

/** Move a list of x, y numbers (or a list of such lists) along with the page. */
function movePoints(a: PDFArray, s: number, tx: number, ty: number) {
  for (let i = 0; i < a.size(); i++) {
    const v = a.lookup(i);
    if (v instanceof PDFArray) movePoints(v, s, tx, ty);
    else if (v instanceof PDFNumber) a.set(i, PDFNumber.of(v.asNumber() * s + (i % 2 ? ty : tx)));
  }
}

// Every page becomes the chosen paper size. Content is scaled to fit and centred, never cut or stretched.
// Each page keeps its own orientation (a landscape page gets landscape paper).
export const run: ToolRun = async (files, options) => {
  const size = SIZES[optionText(options, "size") || "a4"];
  if (!size) throw new Error("Choose a paper size.");
  const doc = await loadPdf(files[0]!);
  const moved = new Set<PDFDict>();
  for (const page of doc.getPages()) {
    const { x, y, width: w, height: h } = visibleBox(page);
    const [W, H] = w > h ? [size[1], size[0]] : size;
    const s = Math.min(W / w, H / h);
    const tx = (W - w * s) / 2 - x * s, ty = (H - h * s) / 2 - y * s;
    page.node.normalize();
    // Clipped to the visible part, so content cropped away earlier does not show up in the new margins.
    const c = doc.context;
    page.node.wrapContentStreams(
      c.register(c.contentStream([pushGraphicsState(), concatTransformationMatrix(s, 0, 0, s, tx, ty), rectangle(x, y, w, h), clip(), endPath()])),
      c.register(c.contentStream([popGraphicsState()])),
    );
    // Links, notes and form boxes sit beside the content, so they are moved the same way.
    const annots = page.node.Annots();
    for (let i = 0; i < (annots?.size() ?? 0); i++) {
      const a = annots!.lookup(i);
      if (!(a instanceof PDFDict) || moved.has(a)) continue;
      moved.add(a);
      for (const k of ["Rect", "QuadPoints", "L", "Vertices", "InkList", "CL"]) {
        const v = a.lookup(PDFName.of(k));
        if (v instanceof PDFArray) movePoints(v, s, tx, ty);
      }
    }
    page.setMediaBox(0, 0, W, H);
    page.setCropBox(0, 0, W, H);
    page.setBleedBox(0, 0, W, H);
    page.setTrimBox(0, 0, W, H);
    page.setArtBox(0, 0, W, H);
  }
  return [{ name: pdfName(files[0]!.name), data: await doc.save(), mime: "application/pdf" }];
};

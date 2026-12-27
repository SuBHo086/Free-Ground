import { concatTransformationMatrix, drawObject, PDFArray, PDFDict, type PDFDocument, PDFName, type PDFPage, PDFRef, PDFStream, popGraphicsState, pushGraphicsState, StandardFonts } from "@cantoo/pdf-lib";

type Edges = readonly [number, number, number, number]; // left, bottom, right, top
const edges = (a: PDFArray): Edges => { const r = a.asRectangle(); return [Math.min(r.x, r.x + r.width), Math.min(r.y, r.y + r.height), Math.max(r.x, r.x + r.width), Math.max(r.y, r.y + r.height)]; };

/** The picture a form box shows right now (for a tick box: its present state), if it has one. */
function lookOf(widget: PDFDict): PDFRef | undefined {
  const n = widget.lookupMaybe(PDFName.of("AP"), PDFDict)?.get(PDFName.of("N"));
  const target = n instanceof PDFRef ? widget.context.lookup(n) : n;
  if (target instanceof PDFStream) return n as PDFRef;
  const state = widget.lookup(PDFName.of("AS"));
  const ref = target instanceof PDFDict && state instanceof PDFName ? target.get(state) : undefined;
  return ref instanceof PDFRef ? ref : undefined;
}

/**
 * Form boxes are painted over everything else on a page, so anything drawn on top of one would vanish behind it. The
 * boxes that are drawn on become part of the page, with what is filled in them; every other box stays fillable.
 * Says whether any box was changed.
 */
export async function settleBoxes(doc: PDFDocument, drawn: { page: PDFPage; box: Edges }[]): Promise<boolean> {
  if (!doc.catalog.lookupMaybe(PDFName.of("AcroForm"), PDFDict)) return false;
  const pageOf = new Map<PDFDict, PDFPage>(), hit = new Set<PDFDict>();
  for (const page of doc.getPages()) {
    const annots = page.node.Annots(), marks = drawn.filter((d) => d.page === page);
    for (let i = 0; i < (annots?.size() ?? 0); i++) {
      const w = annots!.lookup(i), rect = w instanceof PDFDict && w.lookup(PDFName.of("Rect"));
      if (!(w instanceof PDFDict) || !(rect instanceof PDFArray) || w.lookup(PDFName.of("Subtype")) !== PDFName.of("Widget")) continue;
      pageOf.set(w, page);
      const r = edges(rect);
      if (marks.some(({ box: b }) => b[0] < r[2] && b[2] > r[0] && b[1] < r[3] && b[3] > r[1])) hit.add(w);
    }
  }
  if (!hit.size) return false;
  const form = doc.getForm();
  let changed = false;
  for (const field of form.getFields()) {
    const widgets = field.acroField.getWidgets();
    if (!widgets.some((w) => hit.has(w.dict))) continue;
    if (field.needsAppearancesUpdate()) {
      // Letters the built-in font cannot draw: leave the box alone rather than lose what is in it.
      try { field.defaultUpdateAppearances(await doc.embedFont(StandardFonts.Helvetica)); } catch { continue; }
    }
    for (const { dict } of widgets) {
      const page = pageOf.get(dict), ref = lookOf(dict);
      const flags = Number(dict.lookup(PDFName.of("F"))?.toString() ?? 0);
      if (!page || !ref || flags & 34) continue; // 2 + 32: boxes the form keeps hidden stay hidden
      const look = doc.context.lookup(ref, PDFStream).dict;
      const box = edges(look.lookup(PDFName.of("BBox"), PDFArray)), to = edges(dict.lookup(PDFName.of("Rect"), PDFArray));
      const [a, b, c, d, e, f] = (look.lookupMaybe(PDFName.of("Matrix"), PDFArray)?.asArray().map((v) => Number(v.toString())) ?? [1, 0, 0, 1, 0, 0]) as [number, number, number, number, number, number];
      // The PDF rule for drawing a box: its picture, turned by its own matrix, is stretched to fit the box on the page.
      const xs: number[] = [], ys: number[] = [];
      for (const x of [box[0], box[2]]) for (const y of [box[1], box[3]]) { xs.push(a * x + c * y + e); ys.push(b * x + d * y + f); }
      const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
      if (!w || !h) continue;
      const sx = (to[2] - to[0]) / w, sy = (to[3] - to[1]) / h;
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(sx, 0, 0, sy, to[0] - x0 * sx, to[1] - y0 * sy), drawObject(page.node.newXObject("Box", ref)), popGraphicsState());
    }
    form.removeField(field);
    changed = true;
  }
  return changed;
}

import { degrees } from "@cantoo/pdf-lib";
import type { ToolRun } from "../types";
import { loadPdf, lostNote, newPdf, optionText, pdfName, visibleBox } from "../pdfutil";

const A4 = [595.28, 841.89] as const;
const GAP = 12;

// 2 per sheet = landscape A4, side by side. 4 per sheet = portrait A4, 2 x 2. Pages stay sharp (vector, not pictures).
export const run: ToolRun = async (files, options, ctx) => {
  const per = Number(optionText(options, "per") || "2");
  if (per !== 2 && per !== 4) throw new Error("Choose 2 or 4 pages per sheet.");
  const src = await loadPdf(files[0]!);
  const out = await newPdf();
  const [sw, sh] = per === 2 ? [A4[1], A4[0]] : A4;
  const cols = 2, rows = per / 2;
  const cw = (sw - GAP * (cols + 1)) / cols, ch = (sh - GAP * (rows + 1)) / rows;
  const srcPages = src.getPages();
  let sheet = out.addPage([sw, sh]);
  for (const [i, page] of srcPages.entries()) {
    const slot = i % per;
    if (i > 0 && slot === 0) sheet = out.addPage([sw, sh]);
    ctx.onProgress?.((i + 1) / srcPages.length);
    if (!page.node.Contents()) continue; // a truly empty page: leave its cell empty
    const b = visibleBox(page); // only what the reader sees: a cropped-away part must not come back
    const e = await out.embedPage(page, { left: b.x, bottom: b.y, right: b.x + b.width, top: b.y + b.height });
    const r = (((page.getRotation().angle % 360) + 360) % 360);
    const sideways = r === 90 || r === 270;
    const vw = sideways ? e.height : e.width, vh = sideways ? e.width : e.height; // as the reader sees it
    const s = Math.min(cw / vw, ch / vh);
    const col = slot % cols, row = Math.floor(slot / cols);
    // Cell's bottom-left, page centred inside it (rows fill from the top).
    let x = GAP + col * (cw + GAP) + (cw - vw * s) / 2;
    let y = sh - (GAP + (row + 1) * ch + row * GAP) + (ch - vh * s) / 2;
    // A stored turn is applied by hand here: turning clockwise around the drawing point moves the picture, so shift it back.
    if (r === 90) y += vh * s;
    if (r === 180) { x += vw * s; y += vh * s; }
    if (r === 270) x += vw * s;
    sheet.drawPage(e, { x, y, xScale: s, yScale: s, rotate: degrees(-r) });
  }
  return [{ name: pdfName(files[0]!.name), data: await out.save(), mime: "application/pdf", note: lostNote([src]) }];
};

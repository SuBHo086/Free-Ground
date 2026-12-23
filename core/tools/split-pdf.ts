import type { ToolRun } from "../types";
import { dropUnusedXObjects, loadPdf, lostNote, newPdf, optionText, parseRangeGroups, pdfName } from "../pdfutil";

// "3" alone = a new file after every 3 pages. Anything else is ranges: "1-3, 4-6, 7-" = one file per part.
export const run: ToolRun = async (files, options, ctx) => {
  const src = await loadPdf(files[0]!);
  const total = src.getPageCount();
  const spec = optionText(options, "split");
  let groups: number[][];
  if (/^\d+$/.test(spec)) {
    const n = Number(spec);
    if (n < 1) throw new Error("Pages per file must be 1 or more.");
    groups = Array.from({ length: Math.ceil(total / n) }, (_, i) =>
      Array.from({ length: Math.min(n, total - i * n) }, (_, k) => i * n + k),
    );
  } else {
    groups = parseRangeGroups(spec, total);
  }
  if (groups.length < 2) throw new Error("That would give only one file, so nothing is split. Try a smaller number or more ranges.");

  const note = lostNote([src]);
  const out = [];
  for (const [i, g] of groups.entries()) {
    const doc = await newPdf();
    dropUnusedXObjects(src, g);
    for (const p of await doc.copyPages(src, g)) doc.addPage(p);
    out.push({ name: pdfName(files[0]!.name, `_part${i + 1}`), data: await doc.save(), mime: "application/pdf", note });
    ctx.onProgress?.((i + 1) / groups.length);
  }
  return out;
};

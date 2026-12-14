import { zipSync } from "fflate";
import type { FileOutput, ToolRun } from "../types";
import { optionText, parsePages } from "../pdfutil";
import { openRenderer } from "../render";

// Turn PDF pages into pictures (PNG or JPG), drawn by pdf.js in the background. Several pictures are packed into one
// ZIP by default, because browsers often block a download of 50 separate files.

/** "report" + page 3 of 120 -> "report_page_003.png" */
export function imageName(base: string, page: number, total: number, ext: string): string {
  return `${base}_page_${String(page).padStart(String(total).length, "0")}.${ext}`;
}

// Pictures are kept in memory until saved: stop before a phone runs out.
const memoryLimit = () => (((globalThis.navigator as { deviceMemory?: number } | undefined)?.deviceMemory ?? 0) >= 8 ? 1_500_000_000 : 400_000_000);

export const run: ToolRun = async (files, options, ctx) => {
  const input = files[0]!;
  const ext = optionText(options, "to") === "jpg" ? "jpg" : "png";
  const mime = ext === "jpg" ? "image/jpeg" : "image/png";
  const dpi = Math.min(300, Math.max(36, Number(optionText(options, "dpi")) || 150));
  const zip = optionText(options, "pack") !== "separate";
  const base = input.name.replace(/\.pdf$/i, "");

  const r = await openRenderer(input.data);
  try {
    const spec = optionText(options, "pages");
    const pages = spec ? [...new Set(parsePages(spec, r.pageCount))] : Array.from({ length: r.pageCount }, (_, i) => i);
    const pics: FileOutput[] = [];
    let bytes = 0, reduced = 0;
    for (const [n, i] of pages.entries()) {
      const p = await r.render(i, dpi, 0.9, mime);
      bytes += p.data.length;
      if (bytes > memoryLimit()) {
        throw new Error(`These pictures are too big for this device's memory (stopped at page ${i + 1}). Choose fewer pages, a lower picture quality (dpi) or JPG.`);
      }
      if (p.reduced) reduced++;
      pics.push({ name: imageName(base, i + 1, r.pageCount, ext), data: p.data, mime });
      ctx.onProgress?.((n + 1) / pages.length);
    }
    const note = reduced
      ? `${reduced === 1 ? "One page was" : `${reduced} pages were`} drawn a little smaller than ${dpi} dpi, because it is a very large page and the full size would not fit in memory.`
      : undefined;
    if (!zip || pics.length === 1) {
      if (note) pics[0]!.note = note;
      return pics;
    }
    // Pictures are already compressed: the ZIP only bundles them (level 0 = no extra squeezing, much faster).
    const data = zipSync(Object.fromEntries(pics.map((p) => [p.name, p.data])), { level: 0 });
    return [{ name: `${base}_pictures.zip`, data, mime: "application/zip", note: `${pics.length} pictures inside one ZIP file.${note ? " " + note : ""}` }];
  } finally {
    await r.close();
  }
};

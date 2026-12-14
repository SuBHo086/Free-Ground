import type { ToolRun } from "../types";
import { optionText, parsePages } from "../pdfutil";
import { openRenderer } from "../render";

// Copy the text out of a PDF into a plain text file. Only text that is really in the PDF: a scanned page is a picture
// and has none (OCR is not built yet), and the order of text in columns or tables depends on how the PDF was made.

export function assembleText(pages: { no: number; text: string }[], marks: boolean): string {
  return pages
    .map((p) => (marks ? `--- Page ${p.no} ---\n` : "") + p.text.replace(/\n{3,}/g, "\n\n").trim())
    .join("\n\n") + "\n";
}

export const run: ToolRun = async (files, options, ctx) => {
  const input = files[0]!;
  const marks = optionText(options, "marks") !== "plain";
  const r = await openRenderer(input.data);
  try {
    const spec = optionText(options, "pages");
    const pages = spec ? [...new Set(parsePages(spec, r.pageCount))] : Array.from({ length: r.pageCount }, (_, i) => i);
    const out: { no: number; text: string }[] = [];
    let empty = 0;
    for (const [n, i] of pages.entries()) {
      const text = await r.text(i);
      if (!text.trim()) empty++;
      out.push({ no: i + 1, text });
      ctx.onProgress?.((n + 1) / pages.length);
    }
    if (empty === pages.length) {
      throw new Error("No text found. This PDF is probably scans or pictures of pages, so there is no text to copy. Reading text from pictures (OCR) is not available yet.");
    }
    const data = new TextEncoder().encode(assembleText(out, marks));
    const note = empty ? `${empty} of ${pages.length} pages had no text (they are pictures) and are left empty.` : undefined;
    return [{ name: input.name.replace(/\.pdf$/i, "") + ".txt", data, mime: "text/plain", note }];
  } finally {
    await r.close();
  }
};

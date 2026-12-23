import { addNote, eachFile } from "../batch";
import type { FileOutput, ToolRun } from "../types";
import { optionText } from "../pdfutil";
import { MAX_PIXELS, uniqueName } from "../image";

// Convert pictures between JPG, PNG and WebP with the browser's own decoder and encoder (no library).
// SVG files arrive here already drawn as PNG by the main screen (ui/svg.ts): browsers cannot read SVG in a worker.

const TARGETS: Record<string, { mime: string; ext: string }> = {
  jpg: { mime: "image/jpeg", ext: "jpg" },
  png: { mime: "image/png", ext: "png" },
  webp: { mime: "image/webp", ext: "webp" },
};
const QUALITY: Record<string, number> = { high: 0.92, normal: 0.85, small: 0.7 };
export const run: ToolRun = async (files, options, ctx) => {
  const target = TARGETS[optionText(options, "to")] ?? TARGETS.png!;
  const quality = QUALITY[optionText(options, "quality")] ?? QUALITY.high!;
  if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined") {
    throw new Error("This browser cannot convert pictures. Please use an up-to-date Chrome, Edge, Firefox or Safari.");
  }
  // WebP saving is missing in some older Safari versions: they silently give PNG instead. Check once.
  if (target.ext === "webp") {
    const c = new OffscreenCanvas(1, 1);
    c.getContext("2d");
    const probe = await c.convertToBlob({ type: "image/webp" });
    if (probe.type !== "image/webp") throw new Error("This browser cannot save WebP pictures. Choose JPG or PNG, or use an up-to-date browser.");
  }

  const out: FileOutput[] = [];
  const used = new Set<string>();
  const left = await eachFile(files, ctx, async (f) => {
    let bmp: ImageBitmap;
    try {
      bmp = await createImageBitmap(new Blob([f.data as Uint8Array<ArrayBuffer>])); // photo rotation (EXIF) is applied
    } catch {
      throw new Error(`"${f.name}" could not be read. It may be damaged, or a picture type this browser cannot open.`);
    }
    try {
      if (bmp.width * bmp.height > MAX_PIXELS) {
        throw new Error(`"${f.name}" is too large to convert on this device (${bmp.width} x ${bmp.height} pixels).`);
      }
      const canvas = new OffscreenCanvas(bmp.width, bmp.height);
      const g = canvas.getContext("2d")!;
      if (target.ext === "jpg") {
        g.fillStyle = "#ffffff"; // JPG has no see-through parts: they become white
        g.fillRect(0, 0, bmp.width, bmp.height);
      }
      g.drawImage(bmp, 0, 0);
      const blob = await canvas.convertToBlob({ type: target.mime, quality });
      out.push({ name: uniqueName(f.name, target.ext, used), data: new Uint8Array(await blob.arrayBuffer()), mime: target.mime });
    } finally {
      bmp.close();
    }
  });
  addNote(out, left);
  return out;
};


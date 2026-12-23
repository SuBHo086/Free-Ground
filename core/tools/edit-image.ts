import { addNote, eachFile } from "../batch";
import type { FileOutput, ToolRun } from "../types";
import { decodeBitmap, drawOnWhite, saveCanvas, sniff, uniqueName } from "../image";
import { optionText } from "../pdfutil";

// Resize, crop to a shape, rotate and flip pictures. Order: rotate/flip, then crop (centre), then resize.

/** Crop shapes: width:height ratio, plus an exact output size in pixels for ID photos (300 dpi). */
const CROPS: Record<string, { ratio: [number, number]; fixed?: [number, number] }> = {
  "1:1": { ratio: [1, 1] },
  "4:3": { ratio: [4, 3] },
  "3:2": { ratio: [3, 2] },
  "16:9": { ratio: [16, 9] },
  "3:4": { ratio: [3, 4] },
  "2:3": { ratio: [2, 3] },
  "9:16": { ratio: [9, 16] },
  id35x45: { ratio: [35, 45], fixed: [413, 531] }, // 35 x 45 mm
  id2x2: { ratio: [1, 1], fixed: [600, 600] }, // 2 x 2 inch
};

export interface Geometry {
  sx: number; sy: number; sw: number; sh: number; // the part kept, in the rotated picture
  outW: number; outH: number;
}

/**
 * Work out what to keep and how big the result is. `w`,`h` are the size after rotation.
 * `size`: "" = keep, "p50" = percent, "1600" = longest side in pixels (never enlarges).
 */
export function plan(w: number, h: number, crop: string, size: string): Geometry {
  let sx = 0, sy = 0, sw = w, sh = h;
  const c = CROPS[crop];
  if (c) {
    const r = c.ratio[0] / c.ratio[1];
    if (w / h > r) sw = Math.round(h * r); else sh = Math.round(w / r);
    sx = Math.floor((w - sw) / 2);
    sy = Math.floor((h - sh) / 2);
  }
  if (c?.fixed) return { sx, sy, sw, sh, outW: c.fixed[0], outH: c.fixed[1] };
  let k = 1;
  if (size.startsWith("p")) k = Math.min(1, Number(size.slice(1)) / 100 || 1);
  else if (Number(size) > 0) k = Math.min(1, Number(size) / Math.max(sw, sh));
  return { sx, sy, sw, sh, outW: Math.max(1, Math.round(sw * k)), outH: Math.max(1, Math.round(sh * k)) };
}

const QUALITY: Record<string, number> = { high: 0.92, normal: 0.85 };

export const run: ToolRun = async (files, options, ctx) => {
  const turn = Number(optionText(options, "rotate")) || 0;
  const flip = optionText(options, "flip");
  const crop = optionText(options, "crop");
  const size = optionText(options, "size");
  const want = optionText(options, "to") || "same";
  const quality = QUALITY[optionText(options, "quality")] ?? QUALITY.high!;

  const out: FileOutput[] = [];
  const used = new Set<string>();
  const left = await eachFile(files, ctx, async (f) => {
    const kind = want === "same" ? sniff(f.data) : (want as "jpg" | "png" | "webp");
    if (!kind) throw new Error(`"${f.name}" is not a JPG, PNG or WebP picture.`);
    const bmp = await decodeBitmap(f.name, f.data);
    try {
      const sideways = turn === 90 || turn === 270;
      const rw = sideways ? bmp.height : bmp.width, rh = sideways ? bmp.width : bmp.height;
      const white = kind === "jpg";
      const turned = drawOnWhite(rw, rh, (g) => {
        g.translate(rw / 2, rh / 2);
        g.scale(flip === "h" ? -1 : 1, flip === "v" ? -1 : 1);
        g.rotate((turn * Math.PI) / 180);
        g.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
      }, white);
      const p = plan(rw, rh, crop, size);
      const same = p.sx === 0 && p.sy === 0 && p.sw === rw && p.sh === rh && p.outW === rw && p.outH === rh;
      const final = same ? turned : drawOnWhite(p.outW, p.outH, (g) => g.drawImage(turned, p.sx, p.sy, p.sw, p.sh, 0, 0, p.outW, p.outH), white);
      out.push({
        name: uniqueName(f.name, kind, used),
        data: await saveCanvas(final, kind, quality),
        mime: kind === "jpg" ? "image/jpeg" : `image/${kind}`,
      });
    } finally {
      bmp.close();
    }
  });
  addNote(out, left);
  return out;
};

import { addNote, eachFile } from "../batch";
import type { FileOutput, ToolRun } from "../types";
import { canSaveWebp, decodeBitmap, drawOnWhite, saveCanvas, sniff, uniqueName } from "../image";
import { optionText } from "../pdfutil";

// Make pictures smaller by saving them again as JPG or WebP (browser's own encoder, no library).
// Optional "smaller than ___ KB": tries lower quality first, then smaller pixel size, and stops at the first fit.

/**
 * The slider (0 = best quality, 100 = smallest file) as a JPEG/WebP quality and a pixel scale.
 * 0-70: quality falls from 0.92 to 0.40. 70-100: quality stays at 0.40 and the pixels shrink to 35%. Always gets smaller as it moves right.
 */
export function squeezeSettings(s: number): { quality: number; scale: number } {
  const v = Math.min(100, Math.max(0, s));
  if (v <= 70) return { quality: 0.92 - (0.52 * v) / 70, scale: 1 };
  return { quality: 0.4, scale: 1 - (0.65 * (v - 70)) / 30 };
}
const MIN_QUALITY = 0.45; // below this faces and text look bad; shrink the pixels instead
const SCALES = [1, 0.8, 0.65, 0.5, 0.4, 0.3, 0.2];

export interface Fit {
  data: Uint8Array;
  quality: number;
  scale: number;
  reached: boolean;
}

/**
 * Find the best picture that is at most `limit` bytes. `encode(quality, scale)` saves the picture.
 * Keeps full size when it can; otherwise shrinks the pixels step by step. Returns the smallest it found if none fits.
 */
export async function fitToSize(encode: (quality: number, scale: number) => Promise<Uint8Array>, limit: number, top = 0.92): Promise<Fit> {
  let smallest: Fit | null = null;
  for (const scale of SCALES) {
    const floor = await encode(MIN_QUALITY, scale);
    if (!smallest || floor.length < smallest.data.length) smallest = { data: floor, quality: MIN_QUALITY, scale, reached: false };
    if (floor.length > limit) continue;
    // Fits at the lowest allowed quality: find the highest quality that still fits (binary search).
    let lo = MIN_QUALITY, hi = top, best = { data: floor, quality: MIN_QUALITY };
    for (let k = 0; k < 4; k++) {
      const mid = (lo + hi) / 2;
      const d = await encode(mid, scale);
      if (d.length <= limit) { best = { data: d, quality: mid }; lo = mid; } else hi = mid;
    }
    return { ...best, scale, reached: true };
  }
  return smallest!;
}

export const run: ToolRun = async (files, options, ctx) => {
  const fmt = optionText(options, "to") === "webp" ? "webp" : "jpg";
  if (fmt === "webp" && !(await canSaveWebp())) throw new Error("This browser cannot save WebP pictures. Choose JPG, or use an up-to-date browser.");
  const targetText = optionText(options, "target");
  const targetKB = targetText ? Number(targetText.replace(/kb$/i, "").trim()) : 0;
  if (targetText && !(targetKB >= 5)) throw new Error("Type the size as a number of KB, for example 200. The smallest allowed is 5.");
  const squeeze = squeezeSettings(optionText(options, "squeeze") === "" ? 35 : Number(optionText(options, "squeeze")));
  const quality = squeeze.quality;
  const longest = Number(optionText(options, "longest")) || 0;

  const out: FileOutput[] = [];
  const used = new Set<string>();
  const notes: string[] = [];
  const left = await eachFile(files, ctx, async (f) => {
    const bmp = await decodeBitmap(f.name, f.data);
    try {
      const fitScale = longest ? Math.min(1, longest / Math.max(bmp.width, bmp.height)) : 1;
      const base = targetKB ? fitScale : fitScale * squeeze.scale; // an exact size is reached by fitToSize, not by the slider
      const draw = (scale: number) => {
        const w = Math.max(1, Math.round(bmp.width * base * scale)), h = Math.max(1, Math.round(bmp.height * base * scale));
        return drawOnWhite(w, h, (g) => g.drawImage(bmp, 0, 0, w, h), fmt === "jpg");
      };
      let data: Uint8Array;
      let same = false;
      const unchanged = sniff(f.data) === fmt && fitScale === 1;
      if (targetKB && unchanged && f.data.length <= targetKB * 1024) {
        data = f.data; // already under the limit: nothing to do
        same = true;
        notes.push(`"${f.name}" is already under ${targetKB} KB, so it is returned unchanged.`);
      } else if (targetKB) {
        const fit = await fitToSize(async (q, s) => saveCanvas(draw(s), fmt, q), targetKB * 1024);
        data = fit.data;
        if (!fit.reached) notes.push(`"${f.name}": could not get under ${targetKB} KB without making it unreadable. This is the smallest version (${Math.round(data.length / 1024)} KB).`);
      } else {
        data = await saveCanvas(draw(1), fmt, quality);
      }
      // Never make a picture bigger: if it was already small, give it back as it was.
      let ext: string = fmt;
      if (!targetKB && fitScale === 1 && data.length >= f.data.length) {
        data = f.data;
        ext = sniff(f.data) ?? fmt; // keep the original file and its type, even a small PNG
        same = true;
        notes.push(`"${f.name}" was already small, so it is returned unchanged.`);
      }
      out.push({ name: uniqueName(f.name, ext, used), data, mime: ext === "jpg" ? "image/jpeg" : ext === "png" ? "image/png" : "image/webp", unchanged: same || undefined });
    } finally {
      bmp.close();
    }
  });
  if (notes.length) out[0]!.note = notes.join(" ");
  addNote(out, left);
  return out;
};

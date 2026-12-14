// Picture re-encoding with the browser's own built-ins (createImageBitmap + OffscreenCanvas). Works inside our
// background worker, so the screen never freezes. No library, nothing downloaded, nothing leaves the device.

export interface Recoded {
  data: Uint8Array;
  width: number;
  height: number;
}

export const canRecode = () => typeof OffscreenCanvas !== "undefined" && typeof createImageBitmap !== "undefined";

/**
 * Decode a JPEG, shrink it so its longest side is at most `maxSide` pixels (never enlarges), and save it again as JPEG.
 * Returns null if this browser cannot decode that particular picture (it is then left untouched).
 */
export async function recodeJpeg(data: Uint8Array, maxSide: number, quality: number): Promise<Recoded | null> {
  let bmp: ImageBitmap;
  try {
    // "none": keep the colour numbers as stored; the PDF's own colour settings still apply to the new picture.
    bmp = await createImageBitmap(new Blob([data as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }), { colorSpaceConversion: "none" });
  } catch {
    return null;
  }
  try {
    const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const width = Math.max(1, Math.round(bmp.width * s));
    const height = Math.max(1, Math.round(bmp.height * s));
    const canvas = new OffscreenCanvas(width, height);
    const g = canvas.getContext("2d");
    if (!g) return null;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, 0, 0, width, height);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality });
    return { data: new Uint8Array(await blob.arrayBuffer()), width, height };
  } finally {
    bmp.close(); // free the decoded pixels now, not "sometime later"
  }
}

// ---------- shared by the picture tools ----------

// Each pixel needs ~8 bytes while working. 40 MP (~320 MB) is safe on small phones; 8 GB+ devices take 80 MP.
// deviceMemory is Chrome/Edge only; other browsers get the safe limit.
export const MAX_PIXELS = ((globalThis.navigator as { deviceMemory?: number } | undefined)?.deviceMemory ?? 0) >= 8 ? 80_000_000 : 40_000_000;

/** Decode a picture the browser understands (photo rotation from EXIF is applied). */
export async function decodeBitmap(name: string, data: Uint8Array): Promise<ImageBitmap> {
  if (!canRecode()) throw new Error("This browser cannot work with pictures. Please use an up-to-date Chrome, Edge, Firefox or Safari.");
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(new Blob([data as Uint8Array<ArrayBuffer>]));
  } catch {
    throw new Error(`"${name}" could not be read. It may be damaged, or a picture type this browser cannot open.`);
  }
  if (bmp.width * bmp.height > MAX_PIXELS) {
    bmp.close();
    throw new Error(`"${name}" is too large to work on this device.`);
  }
  return bmp;
}

/** "photo.png" -> "photo.webp"; a second "photo" gets "photo (2).webp" so no file overwrites another. */
export function uniqueName(input: string, ext: string, used: Set<string>): string {
  const base = input.replace(/\.[^.]+$/, "") || "picture";
  let name = `${base}.${ext}`;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n}).${ext}`;
  used.add(name.toLowerCase());
  return name;
}

export const FORMATS: Record<string, { mime: string; ext: string }> = {
  jpg: { mime: "image/jpeg", ext: "jpg" },
  png: { mime: "image/png", ext: "png" },
  webp: { mime: "image/webp", ext: "webp" },
};

/** Which of our formats a file is, from its first bytes (not its name). */
export function sniff(d: Uint8Array): "jpg" | "png" | "webp" | null {
  if (d[0] === 0xff && d[1] === 0xd8) return "jpg";
  if (d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47) return "png";
  if (d[0] === 0x52 && d[1] === 0x49 && d[8] === 0x57 && d[9] === 0x45 && d[10] === 0x42 && d[11] === 0x50) return "webp";
  return null;
}

/** WebP saving is missing in some older Safari versions: they silently give PNG instead. */
export async function canSaveWebp(): Promise<boolean> {
  const c = new OffscreenCanvas(1, 1);
  c.getContext("2d");
  return (await c.convertToBlob({ type: "image/webp" })).type === "image/webp";
}

/** Draw onto a white page first when saving as JPG (it has no see-through parts), then save. */
export async function saveCanvas(canvas: OffscreenCanvas, fmt: "jpg" | "png" | "webp", quality: number): Promise<Uint8Array> {
  const blob = await canvas.convertToBlob({ type: FORMATS[fmt]!.mime, quality });
  return new Uint8Array(await blob.arrayBuffer());
}

export function drawOnWhite(w: number, h: number, draw: (g: OffscreenCanvasRenderingContext2D) => void, white: boolean): OffscreenCanvas {
  const canvas = new OffscreenCanvas(w, h);
  const g = canvas.getContext("2d")!;
  if (white) {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
  }
  g.imageSmoothingQuality = "high";
  draw(g);
  return canvas;
}

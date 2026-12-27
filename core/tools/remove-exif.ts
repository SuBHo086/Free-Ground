import { addNote, eachFile } from "../batch";
import type { FileOutput, ToolRun } from "../types";
import { sniff, uniqueName } from "../image";

// Remove hidden data (camera, date, GPS place, editing software, comments) from JPG, PNG and WebP.
// Works on the file's own bytes: the picture itself is NOT re-saved, so quality and size stay exactly the same.

const u16 = (d: Uint8Array, i: number) => (d[i]! << 8) | d[i + 1]!;

/** Photo orientation (1-8) from a JPEG's EXIF block, or 1. Without it a sideways phone photo would turn up sideways. */
export function readOrientation(seg: Uint8Array): number {
  // seg = "Exif\0\0" + TIFF block
  if (seg.length < 22 || String.fromCharCode(...seg.subarray(0, 4)) !== "Exif") return 1;
  const t = seg.subarray(6);
  const le = t[0] === 0x49; // "II" little-endian, "MM" big-endian
  const r16 = (i: number) => (le ? t[i]! | (t[i + 1]! << 8) : (t[i]! << 8) | t[i + 1]!);
  const r32 = (i: number) => (le ? (r16(i) | (r16(i + 2) << 16)) >>> 0 : ((r16(i) << 16) | r16(i + 2)) >>> 0);
  const ifd = r32(4);
  if (ifd + 2 > t.length) return 1;
  const n = r16(ifd);
  for (let k = 0; k < n && ifd + 2 + k * 12 + 12 <= t.length; k++) {
    const e = ifd + 2 + k * 12;
    if (r16(e) === 0x0112) {
      const v = r16(e + 8);
      return v >= 1 && v <= 8 ? v : 1;
    }
  }
  return 1;
}

/** The orientation (1-8) of a whole JPEG file. */
export function jpegOrientation(d: Uint8Array): number {
  for (let i = 2; i + 4 <= d.length && d[i] === 0xff && d[i + 1] !== 0xda; i += 2 + u16(d, i + 2)) {
    const o = d[i + 1] === 0xe1 ? readOrientation(d.subarray(i + 4, i + 2 + u16(d, i + 2))) : 1;
    if (o !== 1) return o;
  }
  return 1;
}

/** A tiny EXIF block holding only the orientation. */
const orientationBlock = (o: number) =>
  Uint8Array.from([0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0]);

const starts = (d: Uint8Array, s: string) => [...s].every((ch, k) => d[k] === ch.charCodeAt(0));
/** App blocks that are part of how the picture looks. Every other one (camera, editing apps, phone makers' own) is dropped. */
const keepApp = (m: number, body: Uint8Array) =>
  (m === 0xe0 && starts(body, "JFIF")) || (m === 0xe2 && starts(body, "ICC_PROFILE")) || (m === 0xee && starts(body, "Adobe"));

export function cleanJpeg(d: Uint8Array): { data: Uint8Array; removed: number } {
  let orient = 1;
  let i = 2;
  const kept: Uint8Array[] = [];
  let insertAt = -1; // index in `kept` where the orientation block goes (after any JFIF APP0)
  while (i + 2 <= d.length) {
    if (d[i] !== 0xff) throw new Error("not a JPEG");
    const m = d[i + 1]!;
    if (m === 0xff) { i++; continue; } // padding
    // End of the picture. Whatever follows (a second picture or a video in motion and HDR photos) can carry its own
    // place and date, so it is dropped.
    if (m === 0xd9) { kept.push(d.subarray(i, i + 2)); break; }
    const len = u16(d, i + 2);
    let end = i + 2 + len;
    if (!(len >= 2) || end > d.length) throw new Error("damaged JPEG");
    const body = d.subarray(i + 4, end);
    if (m === 0xe1) { // EXIF or XMP
      const o = readOrientation(body);
      if (o !== 1) orient = o;
    } else if (m === 0xfe || (m >= 0xe0 && m <= 0xef && !keepApp(m, body))) {
      // comments, Photoshop/IPTC and phone makers' data: dropped
    } else {
      if (m !== 0xe0 && insertAt < 0) insertAt = kept.length;
      if (m === 0xda) { // picture data runs until the next real marker (FF 00 and FF D0-D7 belong to the data)
        while (end < d.length && !(d[end] === 0xff && end + 1 < d.length && d[end + 1] !== 0 && d[end + 1] !== 0xff && !(d[end + 1]! >= 0xd0 && d[end + 1]! <= 0xd7))) end++;
      }
      kept.push(d.subarray(i, end));
    }
    i = end;
  }
  if (insertAt < 0) insertAt = kept.length;
  if (orient !== 1) kept.splice(insertAt, 0, orientationBlock(orient));
  return join([d.subarray(0, 2), ...kept], d.length);
}

function join(parts: Uint8Array[], before: number): { data: Uint8Array; removed: number } {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return { data: out, removed: before - out.length };
}

// Optional PNG blocks that change how the picture looks or moves. Any other optional block (text, EXIF, time, apps' own) is dropped.
const PNG_KEEP = new Set("tRNS gAMA cHRM sRGB iCCP sBIT bKGD pHYs hIST sPLT cICP mDCV cLLI acTL fcTL fdAT".split(" "));

export function cleanPng(d: Uint8Array): { data: Uint8Array; removed: number } {
  const parts: Uint8Array[] = [d.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= d.length) {
    const len = ((d[i]! << 24) | (d[i + 1]! << 16) | (d[i + 2]! << 8) | d[i + 3]!) >>> 0;
    const type = String.fromCharCode(d[i + 4]!, d[i + 5]!, d[i + 6]!, d[i + 7]!);
    const end = i + 12 + len;
    if (end > d.length) throw new Error("damaged PNG");
    if (type[0]! <= "Z" || PNG_KEEP.has(type)) parts.push(d.subarray(i, end)); // a capital first letter = needed to draw it
    i = end;
    if (type === "IEND") break; // anything after the end is not part of the picture
  }
  return join(parts, d.length);
}

const WEBP_KEEP = new Set(["VP8 ", "VP8L", "VP8X", "ALPH", "ANIM", "ANMF", "ICCP"]);

export function cleanWebp(d: Uint8Array): { data: Uint8Array; removed: number } {
  const parts: Uint8Array[] = [];
  let i = 12;
  const stop = Math.min(d.length, 8 + ((d[4]! | (d[5]! << 8) | (d[6]! << 16) | (d[7]! << 24)) >>> 0)); // bytes after the picture's own end are dropped
  while (i + 8 <= stop) {
    const type = String.fromCharCode(d[i]!, d[i + 1]!, d[i + 2]!, d[i + 3]!);
    const len = (d[i + 4]! | (d[i + 5]! << 8) | (d[i + 6]! << 16) | (d[i + 7]! << 24)) >>> 0;
    const end = Math.min(d.length, i + 8 + len + (len & 1)); // chunks are padded to an even size
    if (i + 8 + len > d.length) throw new Error("damaged WebP");
    if (WEBP_KEEP.has(type)) {
      const chunk = d.slice(i, end);
      if (type === "VP8X") chunk[8] = chunk[8]! & ~0x0c; // flags: no EXIF, no XMP
      parts.push(chunk);
    }
    i = end;
  }
  const body = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(12 + body);
  out.set(d.subarray(0, 12));
  const size = 4 + body; // "WEBP" + chunks
  out[4] = size & 255; out[5] = (size >> 8) & 255; out[6] = (size >> 16) & 255; out[7] = (size >>> 24) & 255;
  let o = 12;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return { data: out, removed: d.length - out.length };
}

export const run: ToolRun = async (files, _options, ctx) => {
  const out: FileOutput[] = [];
  const used = new Set<string>();
  let total = 0;
  const left = await eachFile(files, ctx, async (f) => {
    const kind = sniff(f.data);
    if (!kind) throw new Error(`"${f.name}" is not a JPG, PNG or WebP picture. Other types are not supported yet.`);
    let r;
    try {
      r = kind === "jpg" ? cleanJpeg(f.data) : kind === "png" ? cleanPng(f.data) : cleanWebp(f.data);
    } catch {
      throw new Error(`"${f.name}" could not be read. It may be damaged.`);
    }
    total += r.removed;
    const own = f.name.match(/\.([^.]+)$/)?.[1]?.toLowerCase();
    const ext = kind === "jpg" && own === "jpeg" ? "jpeg" : kind; // keep .jpeg as .jpeg
    out.push({ name: uniqueName(f.name, ext, used), data: r.data, mime: kind === "jpg" ? "image/jpeg" : `image/${kind}` });
  });
  const kb = Math.round(total / 102.4) / 10;
  out[0]!.note = total
    ? `Removed hidden data (${kb} KB): camera and phone details, date, place, editing software, comments, and any extra picture or video tucked inside a motion or HDR photo. The picture itself is unchanged. Photo rotation is kept so it still shows upright.`
    : "No hidden data was found. The picture is returned unchanged.";
  addNote(out, left);
  return out;
};

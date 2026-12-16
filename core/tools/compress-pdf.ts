import { PDFArray, PDFDict, PDFName, PDFRawStream, PDFRef, PDFStream, type PDFContext, type PDFObject } from "@cantoo/pdf-lib";
import type { FileOutput, ToolRun } from "../types";
import { canRecode, recodeJpeg } from "../image";
import { loadPdf, newPdf, optionText, pdfName } from "../pdfutil";
import { openRenderer, type PageRenderer } from "../render";

/**
 * Compress PDF.
 * Level "Smart" = everything Light does + re-save JPEG pictures smaller (text, links and layout untouched).
 * Level "Light": no quality loss, the pages look exactly the same.
 * 1. (optional) remove hidden editing data apps leave behind (/PieceInfo, e.g. Photoshop/Illustrator) and old page previews (/Thumb)
 * 2. drop objects nothing points to any more
 * 3. compress any stream that was stored uncompressed (lossless Flate)
 * 4. save with packed object streams
 * Never returns a bigger file.
 */
/** Thrown when a setting cannot make the file smaller. The slider turns it into "nothing more to shrink here"; the old Level menu shows it as an error. */
class NoGain extends Error {}

/**
 * The slider (0 = keep everything, 100 = smallest file) as a way of shrinking.
 * 0-10 Light (lossless). 10-60 Smart: pictures inside shrink, text stays. 60-100 Strong: pages become pictures. Always smaller as it moves right.
 */
export function squeezePlan(s: number):
  | { mode: "light" }
  | { mode: "smart"; maxSide: number; quality: number }
  | { mode: "strong"; dpi: number; quality: number } {
  const v = Math.min(100, Math.max(0, s));
  if (v <= 10) return { mode: "light" };
  if (v <= 60) {
    const t = (v - 10) / 50;
    return { mode: "smart", maxSide: Math.round(2400 - 1200 * t), quality: 0.8 - 0.3 * t };
  }
  const t = (v - 60) / 40;
  // Never below ~110 dpi / 55% quality: lower than that, small print (marksheets, bills) turns to mush.
  return { mode: "strong", dpi: Math.round(150 - 40 * t), quality: 0.75 - 0.2 * t };
}

/**
 * Many PDFs: each is done on its own, one after another, with the same setting. In a batch, a file that cannot be read
 * (damaged, password) is left out with a note instead of stopping the other files.
 */
export const run: ToolRun = async (files, options, ctx) => {
  const outs: FileOutput[] = [];
  const bad: string[] = [];
  for (const [i, f] of files.entries()) {
    const part = { onProgress: (p: number) => ctx.onProgress?.((i + p) / files.length) };
    try {
      outs.push(...(await one(f, options, part)));
    } catch (e) {
      if (files.length === 1) throw e;
      bad.push(f.name);
    }
    ctx.onProgress?.((i + 1) / files.length);
  }
  if (!outs.length) throw new Error(`None of these ${files.length} PDFs could be read. They may be damaged or password-protected.`);
  if (bad.length) {
    // shown with a result that has no note of its own, so it reads as its own line
    const free = outs.findIndex((o) => !o.note);
    const at = free === -1 ? outs.length - 1 : free;
    const last = outs[at]!;
    const left = `Left out ${bad.length === 1 ? "1 file" : `${bad.length} files`} that could not be read (damaged or password-protected): ${bad.join(", ")}.`;
    outs[at] = { ...last, note: last.note ? `${last.note} ${left}` : left };
  }
  return outs;
};

async function one(input: FileFormat, options: unknown, ctx: { onProgress?: (f: number) => void }) {
  if (optionText(options, "squeeze") !== "") {
    // Slider mode (the tool page). Without a slider value the old-style "level" menu still works below (and the tests use it).
    const targetText = optionText(options, "target");
    const plan = squeezePlan(Number(optionText(options, "squeeze")));
    try {
      if (targetText) return await strong(input, options, ctx);
      const hidden = optionText(options, "hidden") === "keep" ? "keep" : "remove";
      if (plan.mode === "light") return await compress(input, { level: "light", hidden }, ctx);
      if (plan.mode === "smart") return await compress(input, { level: "smart", hidden, maxSide: plan.maxSide, jpegQuality: plan.quality }, ctx);
      return await compress(input, { level: "strong", dpi: plan.dpi, jpegQuality: plan.quality }, ctx);
    } catch (e) {
      if (!(e instanceof NoGain)) throw e;
      const hint = plan.mode === "strong" ? "" : " Drag the slider to the far right for the smallest size: pages become pictures and text can no longer be selected.";
      return [{ name: pdfName(input.name), data: input.data, mime: "application/pdf", unchanged: true, note: `Nothing more to shrink at this setting, so the file is returned as it was.${hint}` }];
    }
  }
  return compress(input, options, ctx);
}

async function compress(input: FileFormat, options: unknown, ctx: { onProgress?: (f: number) => void }) {
  if (optionText(options, "level") === "strong") return strong(input, options, ctx);
  const doc = await loadPdf(input);
  const c = doc.context;
  const removeHidden = optionText(options, "hidden") !== "keep";
  ctx.onProgress?.(0.1);

  if (removeHidden) {
    doc.catalog.delete(PDFName.of("PieceInfo"));
    for (const page of doc.getPages()) {
      page.node.delete(PDFName.of("PieceInfo"));
      page.node.delete(PDFName.of("Thumb"));
    }
  }
  ctx.onProgress?.(0.3);

  dropUnreachable(c);
  ctx.onProgress?.(0.35);
  deflateUncompressed(c);
  ctx.onProgress?.(0.4);

  const smart = optionText(options, "level") === "smart";
  let shrunk = 0;
  if (smart) {
    const q = Number(optionText(options, "jpegQuality")), side = Number(optionText(options, "maxSide"));
    const preset = q && side ? { maxSide: side, quality: q } : (PRESETS[optionText(options, "quality")] ?? PRESETS.balanced!);
    shrunk = await shrinkJpegs(c, preset, (f) => ctx.onProgress?.(0.4 + f * 0.55));
  }

  const data = await doc.save({ useObjectStreams: true });
  ctx.onProgress?.(1);
  if (data.length >= input.data.length) {
    throw new NoGain(
      smart
        ? "This PDF is already as small as Smart compression can make it. Its pictures are already small, or are a type Smart does not handle yet. Nothing was changed."
        : "This PDF is already as small as Light compression can make it. Nothing was changed. If it has photos or scans, try Smart.",
    );
  }
  if (smart && shrunk === 0 && data.length > input.data.length * 0.97) {
    throw new NoGain("Smart found no pictures it can shrink in this PDF (they may already be small, or a type it does not handle yet). Try Light, or try Strong (it turns the pages into pictures).");
  }
  return [{ name: pdfName(input.name), data, mime: "application/pdf" }];
}

// ---------- Strong: every page becomes one picture ----------

const STRONG: Record<string, { dpi: number; quality: number }> = {
  good: { dpi: 150, quality: 0.75 },
  balanced: { dpi: 110, quality: 0.62 },
  small: { dpi: 80, quality: 0.45 },
};
// Steps tried, best first, when the user asks for "smaller than ___ KB".
// shortcut: redraws the whole file per step (12-page newspaper, all 7 steps: ~30 s); guess the step from page 1 if users find it slow.
// The last step is the readability floor: it stops here and says so, instead of going on to unreadable pages.
const LADDER = [
  { dpi: 150, quality: 0.75 }, { dpi: 130, quality: 0.68 }, { dpi: 115, quality: 0.6 }, { dpi: 100, quality: 0.55 },
];
const TEXT_GONE = "Text in this file can no longer be selected or searched: every page is now a picture.";

async function strong(input: FileFormat, options: unknown, ctx: { onProgress?: (f: number) => void }) {
  const targetText = optionText(options, "target");
  const targetKB = targetText ? Number(targetText.replace(/kb$/i, "").trim()) : 0;
  if (targetText && !(targetKB >= 10)) throw new Error('Type the size as a number of KB, for example 200. The smallest allowed is 10.');

  const r = await openRenderer(input.data);
  try {
    if (!targetKB) {
      const dpi = Number(optionText(options, "dpi")), jq = Number(optionText(options, "jpegQuality"));
      const p = dpi && jq ? { dpi, quality: jq } : (STRONG[optionText(options, "quality")] ?? STRONG.balanced!);
      const data = await buildFlat(r, p, (f) => ctx.onProgress?.(f));
      if (data.length >= input.data.length) {
        throw new NoGain("Strong would make this PDF bigger, so nothing was changed. This usually means the file is mostly text: try Light or Smart instead.");
      }
      return [{ name: pdfName(input.name), data, mime: "application/pdf", note: TEXT_GONE }];
    }

    const limit = targetKB * 1024;
    let smallest: Uint8Array | null = null;
    for (const [i, step] of LADDER.entries()) {
      const data = await buildFlat(r, step, (f) => ctx.onProgress?.((i + f) / LADDER.length));
      if (!smallest || data.length < smallest.length) smallest = data;
      if (data.length <= limit) {
        return [{ name: pdfName(input.name), data, mime: "application/pdf", note: `Under ${targetKB} KB. ${TEXT_GONE}` }];
      }
    }
    return [{
      name: pdfName(input.name), data: smallest!, mime: "application/pdf",
      note: `Could not get under ${targetKB} KB and keep the pages readable, so it stopped at the smallest readable version (${Math.round(smallest!.length / 1024)} KB). To go lower, try removing pages you do not need, then compress again. ${TEXT_GONE}`,
    }];
  } finally {
    await r.close();
  }
}

type FileFormat = { name: string; data: Uint8Array };

/** One picture per page, each page keeping its size and orientation as the reader sees it. */
async function buildFlat(r: PageRenderer, p: { dpi: number; quality: number }, progress: (f: number) => void): Promise<Uint8Array> {
  const out = await newPdf();
  for (let i = 0; i < r.pageCount; i++) {
    const page = await r.render(i, p.dpi, p.quality);
    const img = await out.embedJpg(page.data);
    out.addPage([page.widthPt, page.heightPt]).drawImage(img, { x: 0, y: 0, width: page.widthPt, height: page.heightPt });
    progress((i + 1) / r.pageCount);
  }
  // Keep the user's own document details (title, author...). Nothing of ours is added.
  const info = r.info;
  if (info.Title) out.setTitle(info.Title);
  if (info.Author) out.setAuthor(info.Author);
  if (info.Subject) out.setSubject(info.Subject);
  if (info.Keywords) out.setKeywords([info.Keywords]);
  if (info.Creator) out.setCreator(info.Creator);
  if (info.Producer) out.setProducer(info.Producer);
  return out.save({ useObjectStreams: true });
}

// ---------- Smart ----------

// Longest side in pixels, and JPEG quality. A full A4 scan is ~2480 x 3508 px at 300 dpi.
const PRESETS: Record<string, { maxSide: number; quality: number }> = {
  good: { maxSide: 2400, quality: 0.8 }, // ~200 dpi on A4
  balanced: { maxSide: 1700, quality: 0.68 }, // ~145 dpi on A4: sharp on screens, fine for most printing
  small: { maxSide: 1200, quality: 0.5 }, // ~100 dpi on A4: for upload forms with size limits
};

const name = (o: PDFObject | undefined) => (o instanceof PDFName ? o.asString() : undefined);

/**
 * Smart: re-save JPEG pictures smaller. Only pictures that can be re-saved safely are touched:
 * plain JPEG (DCTDecode only), 8-bit, RGB or grey, no colour-key mask, no inverted decode, not CMYK.
 * A new picture is kept only if it is at least 10% smaller. Returns how many pictures were replaced.
 */
export async function shrinkJpegs(c: PDFContext, p: { maxSide: number; quality: number }, progress: (f: number) => void): Promise<number> {
  const candidates: [PDFRef, PDFRawStream][] = [];
  for (const [ref, obj] of c.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const d = obj.dict;
    if (name(d.get(PDFName.of("Subtype"))) !== "/Image") continue;
    const filter = d.lookup(PDFName.of("Filter"));
    const only = filter instanceof PDFArray && filter.size() === 1 ? filter.lookup(0) : filter;
    if (name(only) !== "/DCTDecode") continue;
    if (d.has(PDFName.of("DecodeParms")) || d.has(PDFName.of("Decode")) || d.has(PDFName.of("Mask"))) continue;
    if (d.get(PDFName.of("ImageMask"))?.toString() === "true") continue;
    if (d.get(PDFName.of("BitsPerComponent"))?.toString() !== "8") continue;
    const cs = d.lookup(PDFName.of("ColorSpace"));
    const csName = name(cs);
    const iccN = cs instanceof PDFArray && name(cs.lookup(0)) === "/ICCBased" ? (cs.lookup(1) as PDFStream).dict.get(PDFName.of("N"))?.toString() : undefined;
    const ok = csName === "/DeviceRGB" || csName === "/DeviceGray" || iccN === "3" || iccN === "1";
    if (!ok) continue; // CMYK, Lab, special colours: left alone
    candidates.push([ref, obj]);
  }
  if (candidates.length && !canRecode()) {
    throw new Error("This browser cannot shrink pictures. Please use an up-to-date Chrome, Edge, Firefox or Safari, or use Light.");
  }

  let replaced = 0;
  for (const [i, [ref, obj]] of candidates.entries()) {
    const old = obj.getContents();
    const out = await recodeJpeg(old, p.maxSide, p.quality);
    progress((i + 1) / candidates.length);
    if (!out || out.data.length > old.length * 0.9) continue;
    const dict = obj.dict.clone(c);
    dict.set(PDFName.of("Width"), c.obj(out.width));
    dict.set(PDFName.of("Height"), c.obj(out.height));
    // The browser always saves colour JPEGs, so the picture is now RGB (grey pictures stay grey to the eye).
    const cs = dict.lookup(PDFName.of("ColorSpace"));
    if (name(cs) === "/DeviceGray" || (cs instanceof PDFArray && (cs.lookup(1) as PDFStream).dict.get(PDFName.of("N"))?.toString() === "1")) {
      dict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"));
    }
    dict.set(PDFName.of("Length"), c.obj(out.data.length));
    c.assign(ref, PDFRawStream.of(dict, out.data));
    replaced++;
  }
  return replaced;
}

/** Delete every object that cannot be reached from the document's root. */
export function dropUnreachable(c: PDFContext): number {
  const seen = new Set<string>();
  const stack: PDFObject[] = [];
  const push = (o: PDFObject | undefined) => { if (o) stack.push(o); };
  push(c.trailerInfo.Root);
  push(c.trailerInfo.Info);
  push(c.trailerInfo.Encrypt);
  while (stack.length) {
    const o = stack.pop()!;
    if (o instanceof PDFRef) {
      const k = o.tag;
      if (seen.has(k)) continue;
      seen.add(k);
      push(c.lookup(o));
    } else if (o instanceof PDFDict) {
      for (const v of o.values()) push(v);
    } else if (o instanceof PDFArray) {
      for (const v of o.asArray()) push(v);
    } else if (o instanceof PDFStream) {
      push(o.dict);
    }
  }
  let dropped = 0;
  for (const [ref] of c.enumerateIndirectObjects()) {
    if (!seen.has(ref.tag)) { c.delete(ref); dropped++; }
  }
  return dropped;
}

/** Streams stored with no compression at all get lossless Flate. Anything already filtered is left exactly as it is. */
function deflateUncompressed(c: PDFContext) {
  for (const [ref, obj] of c.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || obj.dict.has(PDFName.of("Filter"))) continue;
    const raw = obj.getContents();
    if (raw.length < 256) continue; // too small to gain anything
    const packed = c.flateStream(raw);
    if (packed.getContentsSize() >= raw.length) continue;
    for (const [k, v] of obj.dict.entries()) {
      if (k.asString() !== "/Length" && k.asString() !== "/DecodeParms") packed.dict.set(k, v);
    }
    c.assign(ref, packed);
  }
}

import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef, PDFStream, decodePDFRawStream, type PDFContext, type PDFFont, type PDFObject, type PDFPage } from "@cantoo/pdf-lib";
import type { FileInput } from "./types";

/** Open a PDF without stamping our (or pdf-lib's) name or date into it. */
export async function loadPdf(f: FileInput): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(f.data, { updateMetadata: false });
  } catch {
    throw new Error(`"${f.name}" could not be read. It may be damaged or password-protected.`);
  }
}

const streamBytes = (s: unknown): Uint8Array =>
  s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : (s as PDFStream).getContents();

/**
 * Many PDFs give every page one shared resource list naming ALL the pictures. When pages are copied into a
 * new file, each copy would carry every picture (a 2-page split came out twice the size of the original).
 * Call it on the SOURCE document before copyPages (copied objects stay in the output even if unreferenced later).
 * This gives each page its own list with only the XObjects its content actually draws.
 * Safe by design: if anything about a page looks unusual, that page is left exactly as it is.
 */
export function dropUnusedXObjects(doc: PDFDocument, only?: number[]): void {
  const pages = doc.getPages();
  for (const i of new Set(only ?? doc.getPageIndices())) {
    const page = pages[i]!;
    try {
      const res = page.node.Resources();
      const xo = res?.lookupMaybe(PDFName.of("XObject"), PDFDict);
      const contents = page.node.Contents();
      if (!res || !xo || !contents) continue;
      const streams = contents instanceof PDFArray ? contents.asArray().map((r) => page.node.context.lookup(r)) : [contents];
      const text = streams.map((s) => new TextDecoder("latin1").decode(streamBytes(s))).join("\n");
      const used = new Set([...text.matchAll(/\/([^\s/[\]()<>]+)\s+Do\b/g)].map((m) => m[1]!));
      if ([...used].some((n) => n.includes("#"))) continue; // escaped names: not worth the risk
      const mine = xo.clone(page.node.context);
      for (const key of xo.keys()) if (!used.has(key.decodeText())) mine.delete(key);
      const newRes = res.clone(page.node.context);
      newRes.set(PDFName.of("XObject"), mine);
      page.node.set(PDFName.of("Resources"), newRes);
    } catch {
      /* leave this page untouched */
    }
  }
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

/** Copying pages into a new PDF leaves behind what belongs to the whole document. Says what was lost, or nothing. */
export function lostNote(docs: PDFDocument[]): string | undefined {
  const has = (key: string, list: string) => docs.some((d) => {
    try {
      const o = d.catalog.lookupMaybe(PDFName.of(key), PDFDict);
      const v = o?.lookup(PDFName.of(list));
      return v instanceof PDFArray ? v.size() > 0 : !!v;
    } catch { return false; }
  });
  const lost = [has("AcroForm", "Fields") && "fillable form fields", has("Outlines", "First") && "bookmarks"].filter(Boolean);
  return lost.length ? `Not carried over to the new file: ${lost.join(" and ")}.` : undefined;
}

export const newPdf = () => PDFDocument.create({ updateMetadata: false });

export const optionText = (options: unknown, id: string): string =>
  String((options as Record<string, unknown> | null)?.[id] ?? "").trim();

/**
 * "1-3, 5, 8-" -> groups of zero-based page indices, one group per comma part.
 * Pages are 1-based for the user. "8-" means page 8 to the last page.
 */
export function parseRangeGroups(spec: string, total: number): number[][] {
  const parts = spec.split(/[,;\s]+/).filter(Boolean);
  if (parts.length === 0) throw new Error("Type the pages you want, for example 1-3, 5, 8-");
  return parts.map((p) => {
    const m = /^(\d+)(?:(-)(\d*))?$/.exec(p);
    if (!m) throw new Error(`"${p}" is not a page or range. Use numbers like 1-3, 5, 8-`);
    const from = Number(m[1]);
    const to = m[2] ? (m[3] ? Number(m[3]) : total) : from;
    if (from < 1 || to < from) throw new Error(`"${p}" is not a valid range.`);
    if (to > total) throw new Error(`"${p}" goes past the last page. This PDF has ${total} page${total === 1 ? "" : "s"}.`);
    return Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i);
  });
}

export const parsePages = (spec: string, total: number): number[] => parseRangeGroups(spec, total).flat();

/** The part of a page people see: the crop box where it overlaps the stored page (viewers do the same). What lies outside was cropped away. */
export function visibleBox(page: PDFPage) {
  const edges = (b: { x: number; y: number; width: number; height: number }) =>
    [Math.min(b.x, b.x + b.width), Math.min(b.y, b.y + b.height), Math.max(b.x, b.x + b.width), Math.max(b.y, b.y + b.height)] as const;
  const m = edges(page.getMediaBox()), c = edges(page.getCropBox());
  const x = Math.max(m[0], c[0]), y = Math.max(m[1], c[1]), r = Math.min(m[2], c[2]), t = Math.min(m[3], c[3]);
  return r > x && t > y ? { x, y, width: r - x, height: t - y } : { x: m[0], y: m[1], width: m[2] - m[0], height: m[3] - m[1] };
}

/**
 * The page as the reader SEES it. A page can be stored turned (/Rotate 90 etc.); drawing at raw coordinates would
 * put page numbers on the wrong edge, sideways. `at(vx, vy)` maps "x from the left, y from the bottom of what you see"
 * to the page's own coordinates; `rotate` is the turn text needs to look upright.
 */
export function visualFrame(page: PDFPage) {
  const { x, y, width: w, height: h } = visibleBox(page);
  const r = (((page.getRotation().angle % 360) + 360) % 360) as 0 | 90 | 180 | 270;
  const sideways = r === 90 || r === 270;
  const at = (vx: number, vy: number) =>
    r === 0 ? { x: x + vx, y: y + vy }
    : r === 90 ? { x: x + w - vy, y: y + vx }
    : r === 180 ? { x: x + w - vx, y: y + h - vy }
    : { x: x + vy, y: y + h - vx };
  return { width: sideways ? h : w, height: sideways ? w : h, rotate: r, at };
}

/** Standard PDF fonts only know Western letters. Say so plainly instead of failing deep inside the library. */
export function checkLatin(font: PDFFont, text: string, what: string) {
  // The library does not refuse unknown letters (it would draw garbage), so check against the font's own list.
  const known = new Set(font.getCharacterSet());
  if ([...text].some((ch) => !known.has(ch.codePointAt(0)!))) {
    throw new Error(`${what} can only use English letters, numbers and common symbols for now. Hindi and other scripts are coming later.`);
  }
}

/** Name the output after the input file: "report.pdf" + "_part1" -> "report_part1.pdf". */
export const pdfName = (input: string, tail = "") => input.replace(/\.pdf$/i, "") + tail + ".pdf";

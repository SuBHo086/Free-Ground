import { unzipSync, zipSync } from "fflate";
import { all, kids, mimeOf, parseXml, resolvePath } from "./zipfile";

// Word (.docx) = a ZIP of XML. We read paragraphs, fonts, colours, spacing, lists, tables and pictures, and draw them as
// white pages. Page breaks, headers, footers, text boxes and exact line breaks are not reproduced.
// The XML document stays the source of truth, so a simple edit changes only the paragraph you touched.

export interface Run { text?: string; b?: boolean; i?: boolean; u?: boolean; strike?: boolean; color?: string; size?: number; font?: string; hl?: string; link?: boolean; img?: { path: string; w: number; h: number }; br?: "line" | "page"; tab?: boolean }
export interface Para { t: "p"; idx: number; runs: Run[]; align?: "left" | "center" | "right" | "justify"; heading: number; marker?: string; level: number; before?: number; after?: number; line?: number; left: number; first: number; shade?: string; pageBreakBefore?: boolean }
export interface Cell { blocks: Block[]; span: number; shade?: string; w?: number }
export interface Table { t: "table"; rows: Cell[][]; borders: boolean }
export type Block = Para | Table;
export interface Page { w: number; h: number; mt: number; mb: number; ml: number; mr: number }
export interface DocxFile { parts: Record<string, Uint8Array>; doc: Document; blocks: Block[]; page: Page; text: string }

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const px = (twips: number) => Math.round(twips / 15); // 1440 twips per inch, 96 px per inch
const wAttr = (e: Element | undefined, n: string): string | null => e?.getAttributeNS(W, n) ?? e?.getAttribute("w:" + n) ?? null;
const child = (e: Element | undefined, n: string) => (e ? kids(e, n)[0] : undefined);
const on = (e: Element | undefined): boolean | undefined => (e ? !["0", "false", "off"].includes(wAttr(e, "val") ?? "") : undefined);
const hex = (v: string | null) => (v && /^[0-9a-fA-F]{6}$/.test(v) ? `#${v}` : undefined);

interface PP { align?: Para["align"]; before?: number; after?: number; line?: number; left?: number; first?: number; shade?: string; numId?: string; ilvl?: number; pbb?: boolean; outline?: number }
interface RP { b?: boolean; i?: boolean; u?: boolean; strike?: boolean; color?: string; size?: number; font?: string; hl?: string }
const merge = <T extends object>(a: T, b: T): T => { const o = { ...a }; for (const [k, v] of Object.entries(b)) if (v !== undefined) (o as Record<string, unknown>)[k] = v; return o; };

function readPP(p: Element | undefined): PP {
  if (!p) return {};
  const sp = child(p, "spacing"), ind = child(p, "ind"), jc = wAttr(child(p, "jc"), "val"), num = child(p, "numPr");
  const n = (e: Element | undefined, a: string) => { const v = wAttr(e, a); return v === null || v === "" ? undefined : Number(v); };
  const line = n(sp, "line");
  const rule = wAttr(sp, "lineRule");
  const first = n(ind, "firstLine"), hang = n(ind, "hanging");
  return {
    align: jc === "center" ? "center" : jc === "right" || jc === "end" ? "right" : jc === "both" || jc === "distribute" ? "justify" : jc ? "left" : undefined,
    before: n(sp, "before") !== undefined ? n(sp, "before")! / 20 : undefined,
    after: n(sp, "after") !== undefined ? n(sp, "after")! / 20 : undefined,
    line: line !== undefined && (!rule || rule === "auto") ? line / 240 : undefined,
    left: n(ind, "left") ?? n(ind, "start"),
    first: hang !== undefined ? -hang : first,
    shade: hex(wAttr(child(p, "shd"), "fill")),
    numId: wAttr(child(num, "numId"), "val") ?? undefined,
    ilvl: n(child(num, "ilvl"), "val"),
    pbb: on(child(p, "pageBreakBefore")),
    outline: n(child(p, "outlineLvl"), "val"),
  };
}

function readRP(r: Element | undefined): RP {
  if (!r) return {};
  const u = wAttr(child(r, "u"), "val");
  const sz = wAttr(child(r, "sz"), "val");
  const fonts = child(r, "rFonts");
  const color = wAttr(child(r, "color"), "val");
  const hl = wAttr(child(r, "highlight"), "val");
  return {
    b: on(child(r, "b")), i: on(child(r, "i")), strike: on(child(r, "strike")),
    u: u ? u !== "none" : undefined,
    color: hex(color),
    size: sz ? Number(sz) / 2 : undefined,
    font: wAttr(fonts, "ascii") ?? wAttr(fonts, "hAnsi") ?? wAttr(fonts, "cs") ?? undefined,
    hl: hl && hl !== "none" ? hl : undefined,
  };
}

interface StyleDef { based?: string; name: string; p: PP; r: RP }
interface Numbering { fmt: (numId: string, lvl: number) => { fmt: string; text: string; left?: number; first?: number } | null }

function readStyles(parts: Record<string, Uint8Array>) {
  const styles = new Map<string, StyleDef>();
  let defP: PP = {}, defR: RP = {};
  const b = parts["word/styles.xml"];
  if (b) {
    const d = parseXml(b);
    const dd = all(d, "docDefaults")[0];
    defR = readRP(child(child(dd, "rPrDefault"), "rPr"));
    defP = readPP(child(child(dd, "pPrDefault"), "pPr"));
    for (const s of all(d, "style")) {
      const id = wAttr(s, "styleId");
      if (id) styles.set(id, { based: wAttr(child(s, "basedOn"), "val") ?? undefined, name: wAttr(child(s, "name"), "val") ?? id, p: readPP(child(s, "pPr")), r: readRP(child(s, "rPr")) });
    }
  }
  const chain = (id: string | undefined): StyleDef[] => { const out: StyleDef[] = []; for (let k = 0; id && k < 12; k++) { const s = styles.get(id); if (!s) break; out.unshift(s); id = s.based; } return out; };
  return {
    para: (id?: string) => chain(id).reduce((a, s) => merge(a, s.p), defP),
    run: (pid?: string, cid?: string) => [...chain(pid), ...chain(cid)].reduce((a, s) => merge(a, s.r), defR),
    name: (id?: string) => (id ? styles.get(id)?.name ?? "" : ""),
  };
}

function readNumbering(parts: Record<string, Uint8Array>): Numbering {
  const b = parts["word/numbering.xml"];
  if (!b) return { fmt: () => null };
  const d = parseXml(b);
  const abs = new Map<string, Map<number, { fmt: string; text: string; left?: number; first?: number }>>();
  for (const a of all(d, "abstractNum")) {
    const lv = new Map<number, { fmt: string; text: string; left?: number; first?: number }>();
    for (const l of kids(a, "lvl")) {
      const ind = child(child(l, "pPr"), "ind");
      const left = wAttr(ind, "left") ?? wAttr(ind, "start"), hang = wAttr(ind, "hanging");
      lv.set(Number(wAttr(l, "ilvl")), { fmt: wAttr(child(l, "numFmt"), "val") ?? "decimal", text: wAttr(child(l, "lvlText"), "val") ?? "%1.", left: left ? px(Number(left)) : undefined, first: hang ? -px(Number(hang)) : undefined });
    }
    abs.set(wAttr(a, "abstractNumId") ?? "", lv);
  }
  const num = new Map<string, string>();
  for (const n of all(d, "num")) num.set(wAttr(n, "numId") ?? "", wAttr(child(n, "abstractNumId"), "val") ?? "");
  return { fmt: (numId, lvl) => abs.get(num.get(numId) ?? "")?.get(lvl) ?? null };
}

const roman = (n: number) => { let s = ""; for (const [v, r] of [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]] as const) while (n >= v) { s += r; n -= v; } return s; };
const letters = (n: number) => { let s = ""; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(97 + ((n - 1) % 26)) + s; return s; };
function counter(fmt: string, n: number): string {
  switch (fmt) {
    case "lowerLetter": return letters(n);
    case "upperLetter": return letters(n).toUpperCase();
    case "lowerRoman": return roman(n);
    case "upperRoman": return roman(n).toUpperCase();
    case "decimalZero": return String(n).padStart(2, "0");
    default: return String(n);
  }
}

/** Plain text of one paragraph element (what a person would copy). */
export function paraText(p: Element): string {
  let s = "";
  const walk = (e: Element) => {
    for (const c of kids(e)) {
      if (c.localName === "t") s += c.textContent ?? "";
      else if (c.localName === "tab") s += "\t";
      else if (c.localName === "br" || c.localName === "cr") s += "\n";
      else if (c.localName === "del" || c.localName === "pPr" || c.localName === "rPr") continue;
      else walk(c);
    }
  };
  walk(p);
  return s;
}

export function openDocx(parts: Record<string, Uint8Array>): DocxFile {
  const body = parts["word/document.xml"];
  if (!body) throw new Error("not a Word file");
  const doc = parseXml(body);
  return { parts, doc, ...build(parts, doc) };
}

/** (Re)draw-ready blocks from the XML. Called again after each edit. */
export function build(parts: Record<string, Uint8Array>, doc: Document): { blocks: Block[]; page: Page; text: string } {
  const st = readStyles(parts), numb = readNumbering(parts);
  const rels = new Map<string, string>();
  const rb = parts["word/_rels/document.xml.rels"];
  if (rb) for (const r of all(parseXml(rb), "Relationship")) rels.set(r.getAttribute("Id") ?? "", r.getAttribute("TargetMode") === "External" ? "" : resolvePath("word/document.xml", r.getAttribute("Target") ?? ""));
  const index = new Map<Element, number>();
  all(doc, "p").forEach((p, i) => index.set(p, i));
  const counts = new Map<string, number[]>();
  const text: string[] = [];

  const imageOf = (el: Element): Run | null => {
    const blip = all(el, "blip")[0];
    const id = blip?.getAttributeNS(R, "embed") ?? blip?.getAttribute("r:embed") ?? all(el, "imagedata")[0]?.getAttributeNS(R, "id") ?? all(el, "imagedata")[0]?.getAttribute("r:id");
    const path = id ? rels.get(id) : undefined;
    if (!path || !mimeOf(path) || !parts[path]) return null;
    const ext = all(el, "extent")[0];
    return { img: { path, w: Math.round(Number(ext?.getAttribute("cx") ?? 0) / 9525) || 0, h: Math.round(Number(ext?.getAttribute("cy") ?? 0) / 9525) || 0 } };
  };

  function runs(container: Element, pid: string | undefined, link: boolean, out: Run[]) {
    for (const c of kids(container)) {
      if (c.localName === "r") {
        const rpr = child(c, "rPr");
        const props = merge(st.run(pid, wAttr(child(rpr, "rStyle"), "val") ?? undefined), readRP(rpr));
        const base: Run = { b: props.b, i: props.i, u: props.u, strike: props.strike, color: props.color, size: props.size, font: props.font, hl: props.hl, link };
        for (const x of kids(c)) {
          if (x.localName === "t") out.push({ ...base, text: x.textContent ?? "" });
          else if (x.localName === "tab") out.push({ ...base, tab: true });
          else if (x.localName === "br" || x.localName === "cr") out.push({ ...base, br: wAttr(x, "type") === "page" ? "page" : "line" });
          else if (x.localName === "noBreakHyphen") out.push({ ...base, text: "-" });
          else if (x.localName === "drawing" || x.localName === "pict") { const im = imageOf(x); if (im) out.push({ ...base, ...im }); }
        }
      } else if (["ins", "smartTag", "sdt", "sdtContent", "fldSimple", "customXml"].includes(c.localName)) runs(c, pid, link, out);
      else if (c.localName === "hyperlink") runs(c, pid, true, out);
    }
  }

  function para(p: Element): Para {
    const ppr = child(p, "pPr");
    const sid = wAttr(child(ppr, "pStyle"), "val") ?? undefined;
    const props = merge(st.para(sid), readPP(ppr));
    const out: Run[] = [];
    runs(p, sid, false, out);
    const name = st.name(sid).toLowerCase();
    const hm = /^heading (\d)$/.exec(name) ?? (name === "title" ? ["", "1"] : null);
    const heading = hm ? Number(hm[1]) : props.outline !== undefined && props.outline < 6 ? props.outline + 1 : 0;
    let marker: string | undefined, left = props.left !== undefined ? px(props.left) : 0, first = props.first !== undefined ? px(props.first) : 0;
    const lv = props.numId && props.numId !== "0" ? numb.fmt(props.numId, props.ilvl ?? 0) : null;
    if (lv && props.numId) {
      const level = props.ilvl ?? 0;
      const c = counts.get(props.numId) ?? [];
      c[level] = (c[level] ?? 0) + 1;
      c.length = level + 1;
      counts.set(props.numId, c);
      marker = lv.fmt === "bullet" ? (level % 2 ? "◦" : "•") : lv.text.replace(/%(\d)/g, (_, d) => counter(numb.fmt(props.numId!, Number(d) - 1)?.fmt ?? "decimal", c[Number(d) - 1] ?? 1));
      if (props.left === undefined && lv.left !== undefined) left = lv.left;
      if (props.first === undefined && lv.first !== undefined) first = lv.first;
    }
    text.push(paraText(p));
    return { t: "p", idx: index.get(p) ?? -1, runs: out, align: props.align, heading, marker, level: props.ilvl ?? 0, before: props.before, after: props.after, line: props.line, left, first, shade: props.shade, pageBreakBefore: props.pbb };
  }

  function table(t: Element): Table {
    const pr = child(t, "tblPr");
    const b = child(pr, "tblBorders");
    const grid = (wAttr(child(pr, "tblStyle"), "val") ?? "").toLowerCase().includes("grid");
    const borders = b ? kids(b).some((e) => !["none", "nil"].includes(wAttr(e, "val") ?? "")) : grid;
    return { t: "table", borders, rows: kids(t, "tr").map((tr) => kids(tr, "tc").map((tc) => {
      const cp = child(tc, "tcPr"), w = wAttr(child(cp, "tcW"), "w");
      return { blocks: blocks(tc), span: Number(wAttr(child(cp, "gridSpan"), "val") ?? 1) || 1, shade: hex(wAttr(child(cp, "shd"), "fill")), w: w && wAttr(child(cp, "tcW"), "type") === "dxa" ? px(Number(w)) : undefined };
    })) };
  }

  function blocks(container: Element): Block[] {
    const out: Block[] = [];
    for (const c of kids(container)) {
      if (c.localName === "p") out.push(para(c));
      else if (c.localName === "tbl") out.push(table(c));
      else if (c.localName === "sdt") { const content = child(c, "sdtContent"); if (content) out.push(...blocks(content)); }
    }
    return out;
  }

  const bodyEl = all(doc, "body")[0];
  const sect = all(doc, "sectPr").pop();
  const sz = child(sect, "pgSz"), mar = child(sect, "pgMar");
  const n = (e: Element | undefined, a: string, d: number) => (wAttr(e, a) ? px(Number(wAttr(e, a))) : d);
  const page: Page = { w: n(sz, "w", 816), h: n(sz, "h", 1056), mt: n(mar, "top", 96), mb: n(mar, "bottom", 96), ml: n(mar, "left", 96), mr: n(mar, "right", 96) };
  return { blocks: bodyEl ? blocks(bodyEl) : [], page, text: text.join("\n") };
}

// ---- simple edits: each one changes the XML of the paragraphs you touched and nothing else ----

const mk = (doc: Document, name: string) => doc.createElementNS(W, "w:" + name);
const paragraphs = (doc: Document) => all(doc, "p");
const PARA_CONTENT = new Set(["r", "ins", "hyperlink", "smartTag", "sdt", "fldSimple", "del", "proofErr", "bookmarkStart", "bookmarkEnd"]);

function pPrOf(doc: Document, p: Element): Element {
  let ppr = child(p, "pPr");
  if (!ppr) { ppr = mk(doc, "pPr"); p.insertBefore(ppr, p.firstChild); }
  return ppr;
}

/** Fill a paragraph with new text. Keeps the look of its first piece of text (font, size, colour) and its paragraph style. */
export function setParaText(doc: Document, idx: number, text: string): boolean {
  const p = paragraphs(doc)[idx];
  if (!p) return false;
  const firstRun = all(p, "r").find((r) => !all(r, "drawing")[0] && !all(r, "pict")[0]) ?? all(p, "r")[0];
  const rpr = firstRun ? child(firstRun, "rPr")?.cloneNode(true) as Element | undefined : undefined;
  const keepImages = all(p, "r").filter((r) => all(r, "drawing")[0] || all(r, "pict")[0]).map((r) => r.cloneNode(true));
  for (const c of kids(p)) if (PARA_CONTENT.has(c.localName)) p.removeChild(c);
  const r = mk(doc, "r");
  if (rpr) r.appendChild(rpr);
  text.split("\n").forEach((line, li) => {
    if (li) r.appendChild(mk(doc, "br"));
    line.split("\t").forEach((seg, ti) => {
      if (ti) r.appendChild(mk(doc, "tab"));
      if (seg) { const t = mk(doc, "t"); t.setAttribute("xml:space", "preserve"); t.textContent = seg; r.appendChild(t); }
    });
  });
  p.appendChild(r);
  for (const im of keepImages) p.appendChild(im);
  return true;
}

/** A new paragraph after paragraph `idx`, with the same look. Returns the new paragraph's index. */
export function addParaAfter(doc: Document, idx: number, text = ""): number {
  const ps = paragraphs(doc), p = ps[idx];
  if (!p) return -1;
  const np = mk(doc, "p");
  const ppr = child(p, "pPr")?.cloneNode(true) as Element | undefined;
  if (ppr) { const sr = child(ppr, "sectPr"); if (sr) ppr.removeChild(sr); np.appendChild(ppr); }
  p.parentNode!.insertBefore(np, p.nextSibling);
  const at = paragraphs(doc).indexOf(np);
  const rpr = all(p, "r")[0] && child(all(p, "r")[0]!, "rPr");
  if (rpr || text) {
    const r = mk(doc, "r");
    if (rpr) r.appendChild(rpr.cloneNode(true));
    const t = mk(doc, "t"); t.setAttribute("xml:space", "preserve"); t.textContent = text; r.appendChild(t);
    np.appendChild(r);
  }
  return at;
}

export function deletePara(doc: Document, idx: number): boolean {
  const p = paragraphs(doc)[idx];
  if (!p || !p.parentNode) return false;
  const cell = p.parentNode as Element;
  if (cell.localName === "tc" && kids(cell, "p").length === 1) return false; // a table cell must keep one paragraph
  p.parentNode.removeChild(p);
  return true;
}

/** Space before/after (points) and line spacing (1 = single). Leave a value undefined to keep it. */
export function setSpacing(doc: Document, idx: number, v: { before?: number; after?: number; line?: number }): boolean {
  const p = paragraphs(doc)[idx];
  if (!p) return false;
  const ppr = pPrOf(doc, p);
  let sp = child(ppr, "spacing");
  if (!sp) {
    sp = mk(doc, "spacing");
    // schema order: spacing comes after keep*/numPr/borders/shd/tabs and before ind/jc
    const after = kids(ppr).find((c) => ["ind", "contextualSpacing", "mirrorIndents", "suppressOverlap", "jc", "textDirection", "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr", "sectPr", "pPrChange"].includes(c.localName));
    ppr.insertBefore(sp, after ?? null);
  }
  const set = (k: string, n: number) => sp!.setAttributeNS(W, "w:" + k, String(Math.max(0, Math.round(n))));
  if (v.before !== undefined) set("before", v.before * 20);
  if (v.after !== undefined) set("after", v.after * 20);
  if (v.line !== undefined) { set("line", v.line * 240); sp.setAttributeNS(W, "w:lineRule", "auto"); }
  return true;
}

/** The finished file: the original ZIP with only word/document.xml replaced. */
export function saveDocx(original: Uint8Array, doc: Document): Uint8Array {
  const xml = new XMLSerializer().serializeToString(doc);
  return replaceParts(original, { "word/document.xml": new TextEncoder().encode(xml) });
}

/** Rebuild a ZIP with some parts replaced (and optionally some removed). Everything else is copied as it was. */
export function replaceParts(original: Uint8Array, changes: Record<string, Uint8Array | null>): Uint8Array {
  const all: Record<string, Uint8Array> = unzipSync(original);
  for (const [k, v] of Object.entries(changes)) { if (v) all[k] = v; else delete all[k]; }
  return zipSync(all, { level: 6 });
}

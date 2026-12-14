import { replaceParts } from "./docx";
import { decodeText } from "./text";
import { all, kids, parseXml, resolvePath } from "./zipfile";

// Excel (.xlsx) = a ZIP of XML. We read values AND how they look (column widths, bold, colours, number formats, merged
// cells) so the sheet can be drawn like Excel's own grid. Formulas show their last saved result; charts are not drawn.

export interface Cell { ref: string; v: string; right?: boolean; center?: boolean; b?: boolean; i?: boolean; color?: string; bg?: string }
export interface Merge { r: number; c: number; rs: number; cs: number } // 0-based row/column, spans
export interface SheetView { name: string; path: string; rows: (Cell | undefined)[][]; widths: number[]; heights: Record<number, number>; merges: Merge[]; totalRows: number; totalCols: number }
export interface Workbook { sheets: SheetView[] }

export const colName = (c: number): string => { let s = ""; for (c++; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + ((c - 1) % 26)) + s; return s; };
export const colIndex = (letters: string): number => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
export function parseRef(ref: string): { r: number; c: number } | null {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  return m ? { r: Number(m[2]) - 1, c: colIndex(m[1]!) } : null;
}

const BUILTIN: Record<number, string> = { 1: "0", 2: "0.00", 3: "#,##0", 4: "#,##0.00", 9: "0%", 10: "0.00%", 14: "dd/mm/yyyy", 15: "d-mmm-yy", 16: "d-mmm", 17: "mmm-yy", 18: "h:mm AM/PM", 19: "h:mm:ss AM/PM", 20: "h:mm", 21: "h:mm:ss", 22: "dd/mm/yyyy h:mm", 37: "#,##0", 38: "#,##0", 39: "#,##0.00", 40: "#,##0.00", 45: "mm:ss", 46: "[h]:mm:ss", 47: "mm:ss.0", 48: "##0.0E+0" };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const isDateFormat = (code: string) => /[ymdhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "").replace(/General/gi, ""));

function formatDate(serial: number, code: string, base1904: boolean): string {
  const ms = Math.round((serial - (base1904 ? 24107 : 25569)) * 86400000);
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return String(serial);
  const [Y, M, D, h, mi, s] = [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()];
  const p2 = (n: number) => String(n).padStart(2, "0");
  const ampm = /AM\/PM|A\/P/i.test(code);
  const clean = code.replace(/\[[^\]]*\]/g, "").split(";")[0]!;
  let out = "";
  const re = /"([^"]*)"|\\(.)|(yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s|AM\/PM|A\/P)|(.)/gi;
  const toks = [...clean.matchAll(re)];
  toks.forEach((t, k) => {
    if (t[1] !== undefined) return void (out += t[1]);
    if (t[2] !== undefined) return void (out += t[2]);
    if (t[4] !== undefined) return void (out += t[4]);
    const tok = t[3]!.toLowerCase();
    // "m" means minutes right after hours or right before seconds, otherwise months
    const near = (dir: number) => { for (let j = k + dir; j >= 0 && j < toks.length; j += dir) { const x = toks[j]![3]?.toLowerCase(); if (x) return x; } return ""; };
    const minutes = (tok === "m" || tok === "mm") && (/^h/.test(near(-1)) || /^s/.test(near(1)));
    if (minutes) out += tok === "mm" ? p2(mi) : mi;
    else switch (tok) {
      case "yyyy": out += Y; break;
      case "yy": out += p2(Y % 100); break;
      case "mmmm": out += MONTHS[M]; break;
      case "mmm": out += MONTHS[M]!.slice(0, 3); break;
      case "mm": out += p2(M + 1); break;
      case "m": out += M + 1; break;
      case "dddd": out += DAYS[d.getUTCDay()]; break;
      case "ddd": out += DAYS[d.getUTCDay()]!.slice(0, 3); break;
      case "dd": out += p2(D); break;
      case "d": out += D; break;
      case "hh": out += p2(ampm ? h % 12 || 12 : h); break;
      case "h": out += ampm ? h % 12 || 12 : h; break;
      case "ss": out += p2(s); break;
      case "s": out += s; break;
      default: out += h < 12 ? (tok === "a/p" ? "A" : "AM") : tok === "a/p" ? "P" : "PM";
    }
  });
  return out;
}

/** Show a number the way its Excel format says (the common formats: decimals, thousands, %, currency, dates). */
export function formatNumber(raw: string, code: string | undefined, base1904 = false): string {
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  if (!code || /^general$/i.test(code)) return String(Number(n.toPrecision(11)));
  if (isDateFormat(code)) return formatDate(n, code, base1904);
  let sec = code.split(";")[0]!;
  if (n < 0 && code.split(";")[1]) sec = code.split(";")[1]!;
  const lit = (s: string) => s.replace(/\[\$([^\]-]*)[^\]]*\]/g, "$1").replace(/\[[^\]]*\]/g, "").replace(/"([^"]*)"/g, "$1").replace(/\\(.)/g, "$1").replace(/_./g, " ").replace(/\*./g, "");
  const m = /^(.*?)([#0?][#0?,]*(?:\.[0#?]+)?(?:E[+-]0+)?%?)(.*)$/.exec(sec.replace(/\[\$([^\]-]*)[^\]]*\]/g, "$1"));
  if (!m) return lit(sec) || String(n);
  const [, pre, num, post] = m as unknown as [string, string, string, string];
  const pct = num.includes("%");
  const body = num.replace("%", "");
  const dec = (body.split(".")[1] ?? "").replace(/E.*/, "").length;
  const sci = /E[+-]0+/.test(body);
  let v = pct ? n * 100 : n;
  if (n < 0 && !code.split(";")[1]) v = Math.abs(v);
  else if (n < 0) v = Math.abs(v);
  let text = sci ? v.toExponential(dec).replace("e", "E").replace(/E([+-])(\d)$/, "E$10$2") : v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: body.includes(",") });
  if (pct) text += "%";
  const sign = n < 0 && !code.split(";")[1] ? "-" : "";
  return sign + lit(pre) + text + lit(post);
}

const rgb = (c: Element | undefined): string | undefined => { const v = c?.getAttribute("rgb"); return v && v.length >= 6 ? `#${v.slice(-6)}` : undefined; };

interface Xf { fmt?: string; b?: boolean; i?: boolean; color?: string; bg?: string; right?: boolean; center?: boolean; numeric?: boolean }

function readStyles(parts: Record<string, Uint8Array>): Xf[] {
  const b = parts["xl/styles.xml"];
  if (!b) return [];
  const doc = parseXml(b);
  const fmts = new Map<number, string>();
  for (const n of all(doc, "numFmt")) fmts.set(Number(n.getAttribute("numFmtId")), n.getAttribute("formatCode") ?? "");
  const fonts = all(doc, "fonts")[0] ? kids(all(doc, "fonts")[0]!, "font").map((f) => {
    const colour = kids(f, "color")[0];
    return { b: kids(f, "b")[0] ? kids(f, "b")[0]!.getAttribute("val") !== "0" : false, i: !!kids(f, "i")[0], color: rgb(colour) };
  }) : [];
  const fills = all(doc, "fills")[0] ? kids(all(doc, "fills")[0]!, "fill").map((f) => {
    const pf = kids(f, "patternFill")[0];
    return pf?.getAttribute("patternType") === "solid" ? rgb(kids(pf, "fgColor")[0]) : undefined;
  }) : [];
  const xfs = all(doc, "cellXfs")[0];
  return xfs ? kids(xfs, "xf").map((x) => {
    const id = Number(x.getAttribute("numFmtId") ?? 0);
    const f = fonts[Number(x.getAttribute("fontId") ?? 0)];
    const h = kids(x, "alignment")[0]?.getAttribute("horizontal");
    return { fmt: fmts.get(id) ?? BUILTIN[id], b: f?.b, i: f?.i, color: f?.color && f.color !== "#000000" ? f.color : undefined, bg: fills[Number(x.getAttribute("fillId") ?? 0)], right: h === "right", center: h === "center" || h === "centerContinuous" };
  }) : [];
}

const textOf = (el: Element): string => kids(el).filter((c) => c.localName === "t" || c.localName === "r").map((c) => (c.localName === "t" ? c.textContent ?? "" : kids(c, "t").map((t) => t.textContent ?? "").join(""))).join("");

export const MAX_ROWS = 2000;

/** Only the first rows of a big sheet are drawn, so cut the rest away before the (slow) XML reading. Column widths and merged cells are kept. */
function headOfSheet(bytes: Uint8Array, maxRows: number): Uint8Array {
  if (bytes.length < 400_000) return bytes;
  const text = decodeText(bytes);
  let at = text.indexOf("<sheetData");
  for (let k = 0; k <= maxRows && at >= 0; k++) at = text.indexOf("<row", at + 1);
  if (at < 0) return bytes;
  const end = text.indexOf("</sheetData>", at);
  return end < 0 ? bytes : new TextEncoder().encode(text.slice(0, at) + text.slice(end));
}

/** Open a workbook. Only the first `maxRows` rows of each sheet are turned into cells (big files stay quick). */
export function openXlsx(parts: Record<string, Uint8Array>, maxRows = MAX_ROWS): Workbook {
  const wbBytes = parts["xl/workbook.xml"];
  if (!wbBytes) throw new Error("not a workbook");
  const wb = parseXml(wbBytes);
  const base1904 = all(wb, "workbookPr")[0]?.getAttribute("date1904") === "1";
  const relDoc = parts["xl/_rels/workbook.xml.rels"];
  const target = new Map<string, string>();
  if (relDoc) for (const r of all(parseXml(relDoc), "Relationship")) target.set(r.getAttribute("Id") ?? "", resolvePath("xl/workbook.xml", r.getAttribute("Target") ?? ""));
  const sst = parts["xl/sharedStrings.xml"] ? all(parseXml(parts["xl/sharedStrings.xml"]), "si").map(textOf) : [];
  const xfs = readStyles(parts);
  const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const sheets: SheetView[] = [];
  for (const s of all(wb, "sheet")) {
    if (s.getAttribute("state") === "hidden" || s.getAttribute("state") === "veryHidden") continue;
    const path = target.get(s.getAttributeNS(R, "id") ?? "");
    const bytes = path ? parts[path] : undefined;
    const name = s.getAttribute("name") ?? "Sheet";
    if (!bytes) { sheets.push({ name, path: path ?? "", rows: [], widths: [], heights: {}, merges: [], totalRows: 0, totalCols: 0 }); continue; }
    const doc = parseXml(headOfSheet(bytes, maxRows));
    const dim = parseRef((all(doc, "dimension")[0]?.getAttribute("ref") ?? "").split(":").pop() ?? "");
    const widths: number[] = [];
    for (const c of all(doc, "col")) {
      const w = Math.round(Number(c.getAttribute("width") ?? 8.43) * 7 + 5);
      if (c.getAttribute("hidden") === "1") continue;
      for (let k = Number(c.getAttribute("min")) - 1; k < Math.min(Number(c.getAttribute("max")), 200); k++) widths[k] = w;
    }
    const rows: (Cell | undefined)[][] = [];
    const heights: Record<number, number> = {};
    let seenRows = 0, maxCol = -1, lastRow = -1;
    const sheetData = all(doc, "sheetData")[0];
    for (const row of sheetData ? kids(sheetData, "row") : []) {
      const rIdx = Number(row.getAttribute("r") ?? lastRow + 2) - 1;
      lastRow = Math.max(lastRow, rIdx);
      if (seenRows++ >= maxRows) continue; // keep counting, stop building
      if (row.getAttribute("customHeight") === "1" && row.getAttribute("ht")) heights[rIdx] = Math.round(Number(row.getAttribute("ht")) * 1.333);
      const line: (Cell | undefined)[] = (rows[rIdx] = []);
      let col = -1;
      for (const c of kids(row, "c")) {
        const ref = c.getAttribute("r") ?? "";
        col = parseRef(ref)?.c ?? col + 1;
        const t = c.getAttribute("t");
        const vEl = kids(c, "v")[0]?.textContent ?? "";
        const xf = xfs[Number(c.getAttribute("s") ?? 0)] ?? {};
        let v = "", num = false;
        if (t === "s") v = sst[Number(vEl)] ?? "";
        else if (t === "inlineStr") v = kids(c, "is")[0] ? textOf(kids(c, "is")[0]!) : "";
        else if (t === "b") v = vEl === "1" ? "TRUE" : "FALSE";
        else if (t === "str" || t === "e") v = vEl;
        else if (vEl !== "") { v = formatNumber(vEl, xf.fmt, base1904); num = true; }
        if (v === "" && !xf.bg) continue;
        maxCol = Math.max(maxCol, col);
        line[col] = { ref, v, right: xf.right || (num && !xf.center && !xf.right) || (t === "b" || t === "e" ? true : false), center: xf.center, b: xf.b, i: xf.i, color: xf.color, bg: xf.bg };
        if (t === "b" || t === "e") line[col]!.center = true, line[col]!.right = false;
      }
    }
    const merges: Merge[] = [];
    for (const m of all(doc, "mergeCell")) {
      const [a, b] = (m.getAttribute("ref") ?? "").split(":").map((x) => parseRef(x));
      if (a && b && a.r < maxRows) merges.push({ r: a.r, c: a.c, rs: b.r - a.r + 1, cs: b.c - a.c + 1 });
    }
    sheets.push({ name, path: path!, rows, widths, heights, merges, totalRows: Math.max(lastRow + 1, dim ? dim.r + 1 : 0), totalCols: Math.max(maxCol + 1, dim ? dim.c + 1 : 0) });
  }
  return { sheets };
}


// ---- simple edit: change what a cell holds, keep everything else in the file ----

const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

/** Put a value in one cell of a sheet's XML. Numbers stay numbers; anything else becomes text. Returns false if the cell address is invalid. */
export function setCellValue(doc: Document, ref: string, value: string): boolean {
  const at = parseRef(ref);
  const sheetData = all(doc, "sheetData")[0];
  if (!at || !sheetData) return false;
  let row = kids(sheetData, "row").find((r) => Number(r.getAttribute("r")) === at.r + 1);
  if (!row) {
    row = doc.createElementNS(NS, "row");
    row.setAttribute("r", String(at.r + 1));
    const next = kids(sheetData, "row").find((r) => Number(r.getAttribute("r")) > at.r + 1);
    sheetData.insertBefore(row, next ?? null);
  }
  let cell = kids(row, "c").find((c) => c.getAttribute("r") === ref);
  if (!cell) {
    cell = doc.createElementNS(NS, "c");
    cell.setAttribute("r", ref);
    const next = kids(row, "c").find((c) => (parseRef(c.getAttribute("r") ?? "")?.c ?? -1) > at.c);
    row.insertBefore(cell, next ?? null);
  }
  for (const c of kids(cell)) cell.removeChild(c); // drops an old formula, value and text
  cell.removeAttribute("t");
  const v = value.trim();
  if (v === "") return true;
  if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(v)) {
    const e = doc.createElementNS(NS, "v");
    e.textContent = String(Number(v));
    cell.appendChild(e);
  } else {
    cell.setAttribute("t", "inlineStr");
    const is = doc.createElementNS(NS, "is"), t = doc.createElementNS(NS, "t");
    t.setAttribute("xml:space", "preserve");
    t.textContent = value;
    is.appendChild(t);
    cell.appendChild(is);
  }
  return true;
}

/** The finished file: the original ZIP with the changed sheets replaced. Excel is told to recalculate its formulas when it opens the file. */
export function saveXlsx(original: Uint8Array, sheets: Map<string, Document>, parts: Record<string, Uint8Array>): Uint8Array {
  const td = new TextDecoder(), te = new TextEncoder();
  const changes: Record<string, Uint8Array | null> = {};
  for (const [path, doc] of sheets) changes[path] = te.encode(new XMLSerializer().serializeToString(doc));
  const wb = parts["xl/workbook.xml"];
  if (wb) {
    let s = td.decode(wb);
    if (/<calcPr\b/.test(s)) s = s.replace(/<calcPr\b([^>]*?)(\/?)>/, (m, a: string, c: string) => (/fullCalcOnLoad/.test(a) ? m : `<calcPr${a} fullCalcOnLoad="1"${c}>`));
    else s = s.replace(/<\/workbook>/, `<calcPr fullCalcOnLoad="1"/></workbook>`);
    changes["xl/workbook.xml"] = te.encode(s);
  }
  if (parts["xl/calcChain.xml"]) { // a stale list of formula cells would make Excel ask to "repair" the file
    changes["xl/calcChain.xml"] = null;
    const ct = parts["[Content_Types].xml"], rl = parts["xl/_rels/workbook.xml.rels"];
    if (ct) changes["[Content_Types].xml"] = te.encode(td.decode(ct).replace(/<Override[^>]*calcChain[^>]*\/>/, ""));
    if (rl) changes["xl/_rels/workbook.xml.rels"] = te.encode(td.decode(rl).replace(/<Relationship[^>]*calcChain[^>]*\/>/, ""));
  }
  return replaceParts(original, changes);
}

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { outputName } from "../../core/naming";
import { loadNaming } from "../prefs";
import { canReplaceInPlace, saveFile } from "../save";
import { addParaAfter, build, deletePara, openDocx, paraText, saveDocx, setParaText, setSpacing, type Block, type Para, type Run } from "./docx";
import { colName, MAX_ROWS, openXlsx, saveXlsx, setCellValue, type SheetView, type Workbook } from "./xlsx";
import { entries, mimeOf, parseXml } from "./zipfile";
import { clampZoom, usePinch, ZoomBar, type PinchMid } from "./zoom";

// Word and Excel files drawn like Word and Excel (white pages / a cell grid), with a few simple edits.
// Everything happens in memory on this device. Saving makes a new file; it never touches the original unless Settings says so.

const MIME = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

async function saveCopy(file: File, bytes: Uint8Array, mime: string): Promise<string> {
  const prefs = loadNaming();
  const replace = prefs.mode === "replace" && canReplaceInPlace();
  const name = outputName(file.name, file.name, replace ? prefs : { ...prefs, mode: prefs.mode === "replace" ? "suffix" : prefs.mode });
  const how = await saveFile(name, bytes, mime, replace);
  return how === "cancelled" ? "Not saved." : how === "picked" ? `Saved as ${name}.` : `Saved as a new file named ${name} (check your Downloads folder).`;
}

export default function OfficeView({ kind, file, data }: { kind: "docx" | "xlsx"; file: File; data: Uint8Array }) {
  const [state, setState] = useState<{ parts: Record<string, Uint8Array> } | "error" | null>(null);
  useEffect(() => {
    setState(null);
    const t = setTimeout(() => {
      try { setState({ parts: entries(data, () => true) }); } catch { setState("error"); }
    }, 0); // let "Reading…" show first
    return () => clearTimeout(t);
  }, [data]);
  if (!state) return <p className="muted" aria-live="polite">Reading the {kind === "docx" ? "document" : "workbook"}…</p>;
  const bad = <p className="error" role="alert">This {kind === "docx" ? "document" : "workbook"} could not be read. It may be damaged, password-protected, or an older format.</p>;
  if (state === "error") return bad;
  try {
    return kind === "docx" ? <DocxView file={file} data={data} parts={state.parts} /> : <XlsxView file={file} data={data} parts={state.parts} />;
  } catch {
    return bad;
  }
}

// ---------------------------------------------------------------- Word

const HL: Record<string, string> = { yellow: "#ffff00", green: "#00ff00", cyan: "#00ffff", magenta: "#ff00ff", red: "#ff0000", blue: "#0000ff", lightGray: "#d3d3d3", darkGray: "#a9a9a9" };
const fontStack = (f?: string) => (f ? `"${f.replace(/["\\]/g, "")}", ` : "") + `Calibri, Carlito, "Segoe UI", "Noto Sans", system-ui, sans-serif`;

function RunView({ r, urls }: { r: Run; urls: Record<string, string> }) {
  if (r.img) return <img contentEditable={false} src={urls[r.img.path]} alt="" style={{ width: r.img.w || undefined, maxWidth: "100%", height: "auto", verticalAlign: "bottom" }} />;
  if (r.br === "line") return <br />;
  if (r.br === "page") return null;
  const style: CSSProperties = {
    fontWeight: r.b ? 700 : undefined, fontStyle: r.i ? "italic" : undefined,
    textDecoration: [r.u || r.link ? "underline" : "", r.strike ? "line-through" : ""].filter(Boolean).join(" ") || undefined,
    color: r.color ?? (r.link ? "#0563c1" : undefined), fontSize: r.size ? `${r.size}pt` : undefined,
    fontFamily: r.font ? fontStack(r.font) : undefined, background: r.hl ? HL[r.hl] ?? "#ffff00" : undefined,
  };
  return <span style={style}>{r.tab ? "\t" : r.text}</span>;
}

function ParaView({ p, ver, urls, editing, selected, onSelect, onCommit, onEnter }: {
  p: Para; ver: number; urls: Record<string, string>; editing: boolean; selected: boolean;
  onSelect: (idx: number) => void; onCommit: (idx: number, text: string) => void; onEnter: (idx: number, text: string) => void;
}) {
  const style: CSSProperties = {
    textAlign: p.align, marginTop: `${p.before ?? 0}pt`, marginBottom: `${p.after ?? 0}pt`, lineHeight: p.line ?? 1.15,
    paddingLeft: Math.max(0, p.left), textIndent: p.marker ? undefined : p.first || undefined, background: p.shade,
  };
  const empty = p.runs.length === 0;
  const body = (
    <div
      key={ver} className="dx-t" data-idx={p.idx}
      contentEditable={editing && p.idx >= 0} suppressContentEditableWarning spellCheck={false}
      onFocus={() => onSelect(p.idx)}
      onBlur={(e) => { const t = e.currentTarget.innerText.replace(/\n$/, ""); if (t !== paraText0(p)) onCommit(p.idx, t); }}
      onPaste={(e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }}
      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onEnter(p.idx, e.currentTarget.innerText.replace(/\n$/, "")); } }}
    >
      {p.runs.map((r, i) => <RunView key={i} r={r} urls={urls} />)}
      {empty && <br />}
    </div>
  );
  return (
    <div className={`dx-p${selected ? " is-sel" : ""}`} style={style} role={p.heading ? "heading" : undefined} aria-level={p.heading || undefined}>
      {p.marker ? <><span className="dx-m" contentEditable={false} style={{ width: -p.first || 24, marginLeft: p.first }}>{p.marker}</span>{body}</> : body}
    </div>
  );
}
const paraText0 = (p: Para) => p.runs.map((r) => (r.br === "line" ? "\n" : r.tab ? "\t" : r.text ?? "")).join("");

function Blocks({ blocks, ...rest }: { blocks: Block[] } & Omit<Parameters<typeof ParaView>[0], "p">): ReactNode {
  return blocks.map((b, i) =>
    b.t === "p" ? <ParaView key={i} p={b} {...rest} /> : (
      <div className="dx-tblwrap" key={i}>
        <table className={`dx-tbl${b.borders ? " bordered" : ""}`}>
          <tbody>
            {b.rows.map((row, ri) => (
              <tr key={ri}>
                {row.map((c, ci) => <td key={ci} colSpan={c.span} style={{ background: c.shade, width: c.w }}><Blocks blocks={c.blocks} {...rest} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ));
}

/** Pages are cut where the file has a page break; Word's own automatic page ends are not reproduced. */
function paginate(blocks: Block[]): Block[][] {
  const pages: Block[][] = [[]];
  for (const b of blocks) {
    if (b.t === "p" && b.pageBreakBefore && pages[pages.length - 1]!.length) pages.push([]);
    pages[pages.length - 1]!.push(b);
    if (b.t === "p" && b.runs.some((r) => r.br === "page")) pages.push([]);
  }
  return pages.length > 1 && pages[pages.length - 1]!.length === 0 ? pages.slice(0, -1) : pages;
}

function DocxView({ file, data, parts }: { file: File; data: Uint8Array; parts: Record<string, Uint8Array> }) {
  const opened = useMemo(() => openDocx(parts), [parts]);
  const doc = useRef<Document>(opened.doc);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState(false);
  const [sel, setSel] = useState(-1);
  const [msg, setMsg] = useState("");
  const [focusIdx, setFocusIdx] = useState(-1);
  const undo = useRef<string[]>([]);
  const redo = useRef<string[]>([]);
  const dirty = useRef(false);
  const ser = () => new XMLSerializer().serializeToString(doc.current);

  const built = useMemo(() => (version === 0 ? opened : build(parts, doc.current)), [version, opened, parts]);
  const pages = useMemo(() => paginate(built.blocks), [built]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const m: Record<string, string> = {};
    for (const [k, v] of Object.entries(parts)) { const mime = k.startsWith("word/media/") ? mimeOf(k) : null; if (mime) m[k] = URL.createObjectURL(new Blob([v as Uint8Array<ArrayBuffer>], { type: mime })); }
    setUrls(m);
    return () => { for (const u of Object.values(m)) URL.revokeObjectURL(u); };
  }, [parts]);
  useEffect(() => { if (focusIdx >= 0) (document.querySelector(`.dx-t[data-idx="${focusIdx}"]`) as HTMLElement | null)?.focus(); }, [focusIdx, version]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  /** Typing in a paragraph is applied when it loses focus; apply it first if a button is used while still typing in it. */
  const flush = () => {
    const a = document.activeElement as HTMLElement | null;
    if (!a?.classList.contains("dx-t")) return;
    const i = Number(a.dataset.idx), p = doc.current.getElementsByTagNameNS("*", "p")[i];
    const t = a.innerText.replace(/\n$/, "");
    if (p && t !== paraText(p)) setParaText(doc.current, i, t);
  };
  const change = useCallback((fn: () => boolean, then?: () => void) => {
    flush();
    const before = ser();
    if (!fn()) return;
    undo.current.push(before); if (undo.current.length > 40) undo.current.shift();
    redo.current = []; dirty.current = true; setMsg(""); setVersion((v) => v + 1);
    then?.();
  }, []);
  const restore = (xml: string) => { doc.current = parseXml(new TextEncoder().encode(xml)); dirty.current = true; setVersion((v) => v + 1); };
  const page = built.page;
  const z = useDocZoom(page.w);
  const sp = sel >= 0 ? built.blocks.flatMap(flat).find((p) => p.idx === sel) : undefined;

  const common = {
    urls, ver: version, editing, selected: false,
    onSelect: (i: number) => setSel(i),
    onCommit: (i: number, t: string) => change(() => setParaText(doc.current, i, t)),
    onEnter: (i: number, t: string) => {
      const cur = paraText(doc.current.getElementsByTagNameNS("*", "p")[i]!);
      const before = ser();
      if (t !== cur) setParaText(doc.current, i, t);
      const at = addParaAfter(doc.current, i);
      if (at < 0) return;
      undo.current.push(before); redo.current = []; dirty.current = true; setVersion((v) => v + 1); setFocusIdx(at); setSel(at);
    },
  };

  const save = async () => {
    try {
      flush();
      setMsg(await saveCopy(file, saveDocx(data, doc.current), MIME.docx));
      dirty.current = false;
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not save."); }
  };
  const spacing = (v: { before?: number; after?: number; line?: number }) => sel >= 0 && change(() => setSpacing(doc.current, sel, v));

  return (
    <>
      <div className="of-bar" role="toolbar" aria-label="Document">
        <ZoomBar zoom={z.zoom} setZoom={z.zoomAt} fit={z.fit} />
        {!editing ? <button className="btn" onClick={() => setEditing(true)}>Edit</button> : (
          <>
            <button className="btn primary" onClick={save}>Save a copy</button>
            <button className="btn" disabled={!undo.current.length} onClick={() => { const x = undo.current.pop(); if (x) { redo.current.push(ser()); restore(x); } }}>Undo</button>
            <button className="btn" disabled={!redo.current.length} onClick={() => { const x = redo.current.pop(); if (x) { undo.current.push(ser()); restore(x); } }}>Redo</button>
            <button className="btn" disabled={sel < 0} onClick={() => change(() => { const at = addParaAfter(doc.current, sel); if (at >= 0) setFocusIdx(at); return at >= 0; })}>Add paragraph below</button>
            <button className="btn" disabled={sel < 0} onClick={() => change(() => deletePara(doc.current, sel))}>Delete paragraph</button>
            <label className="of-field">Space before
              <select disabled={sel < 0} value={String(sp?.before ?? 0)} onChange={(e) => spacing({ before: Number(e.target.value) })}>{[0, 3, 6, 8, 12, 18, 24].map((n) => <option key={n} value={n}>{n} pt</option>)}</select>
            </label>
            <label className="of-field">Space after
              <select disabled={sel < 0} value={String(sp?.after ?? 0)} onChange={(e) => spacing({ after: Number(e.target.value) })}>{[0, 3, 6, 8, 12, 18, 24].map((n) => <option key={n} value={n}>{n} pt</option>)}</select>
            </label>
            <label className="of-field">Line spacing
              <select disabled={sel < 0} value={String(Math.round((sp?.line ?? 1.15) * 100) / 100)} onChange={(e) => spacing({ line: Number(e.target.value) })}>{[1, 1.15, 1.5, 2, 2.5].map((n) => <option key={n} value={n}>{n}</option>)}</select>
            </label>
            <button className="btn" onClick={() => setEditing(false)}>Done</button>
          </>
        )}
      </div>
      {msg && <p aria-live="polite" className="saved">{msg}</p>}
      {editing
        ? <p className="notice" role="note">Click a paragraph to type in it. Enter starts a new paragraph. If a paragraph mixes bold, colours or sizes, they are replaced by the look of its first words. Pictures stay. Everything else in the file is kept as it was.</p>
        : <p className="notice" role="note">Approximate view: fonts, headers, footers and the exact page ends may differ from Word.</p>}
      <div className="dx" ref={z.setBox} style={{ "--pw": `${page.w}px`, "--ph": `${page.h}px`, "--pt": `${page.mt}px`, "--pb": `${page.mb}px`, "--pl": `${page.ml}px`, "--pr": `${page.mr}px` } as CSSProperties}>
        <div className="dx-zoom" style={{ zoom: z.zoom }}>
          {pages.map((blocks, i) => (
            <article className="dx-page" key={i} aria-label={`Page ${i + 1}`}>
              <Blocks blocks={blocks} {...common} selected={false} />
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
/**
 * Zoom for the Word view. Pages keep their real width and margins; the view starts scaled down to fit the screen
 * (never above 100%), and the user can zoom with the buttons or pinch. The point under the fingers stays in place.
 */
function useDocZoom(pageW: number) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(0); // 0 until the screen width is known
  const [fit, setFit] = useState(1);
  const base = useRef(0);
  useEffect(() => {
    if (!box) return;
    const ro = new ResizeObserver(([e]) => {
      const f = clampZoom(((e?.contentRect.width ?? 800) - 16) / pageW);
      setFit(f);
      setZoom((z) => z || Math.min(1, f));
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, [box, pageW]);
  const zoomAt = (next: number, mid?: PinchMid) => {
    const old = zoom || 1;
    if (!box) return setZoom(next);
    const r = box.getBoundingClientRect();
    const mx = mid ? mid.x - r.left : box.clientWidth / 2, my = mid ? mid.y - r.top : 0;
    const cx = (box.scrollLeft + mx) / old;
    setZoom(next);
    requestAnimationFrame(() => {
      box.scrollLeft = cx * next - mx;
      if (mid) window.scrollBy(0, my * (next / old - 1));
    });
  };
  usePinch(box, {
    move: (ratio, mid) => { if (!base.current) base.current = zoom || 1; zoomAt(clampZoom(base.current * ratio), mid); },
    end: () => { base.current = 0; },
  });
  return { zoom: zoom || 1, fit, zoomAt, setBox };
}

const flat = (b: Block): Para[] => (b.t === "p" ? [b] : b.rows.flat().flatMap((c) => c.blocks.flatMap(flat)));

// ---------------------------------------------------------------- Excel

const MIN_COLS = 12, MIN_ROWS = 40;

function XlsxView({ file, data, parts }: { file: File; data: Uint8Array; parts: Record<string, Uint8Array> }) {
  const wb = useMemo<Workbook>(() => openXlsx(parts), [parts]);
  const [tab, setTab] = useState(0);
  const [editing, setEditing] = useState(false);
  const [sel, setSel] = useState<{ r: number; c: number } | null>(null);
  const [typing, setTyping] = useState<string | null>(null); // the text in the cell being edited
  const [, bump] = useState(0);
  const [msg, setMsg] = useState("");
  const docs = useRef(new Map<string, Document>());
  const dirty = useRef(false);
  const selectAll = useRef(true);
  const scroller = useRef<HTMLDivElement>(null);
  // Zoom: the sheet keeps its real column widths; pinch or the buttons scale it. "Fit width" shows every used column.
  const [xlBox, setXlBox] = useState<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const pinchBase = useRef(0);
  const zoomAt = (next: number, mid?: PinchMid) => {
    const el = scroller.current;
    if (!el) return setZoom(next);
    const r = el.getBoundingClientRect();
    const mx = mid ? mid.x - r.left : el.clientWidth / 2, my = mid ? mid.y - r.top : el.clientHeight / 2;
    const cx = (el.scrollLeft + mx) / zoom, cy = (el.scrollTop + my) / zoom;
    setZoom(next);
    requestAnimationFrame(() => { el.scrollLeft = cx * next - mx; el.scrollTop = cy * next - my; });
  };
  usePinch(xlBox, {
    move: (ratio, mid) => { if (!pinchBase.current) pinchBase.current = zoom; zoomAt(clampZoom(pinchBase.current * ratio), mid); },
    end: () => { pinchBase.current = 0; },
  });
  const xlFit = () => (scroller.current?.clientWidth ?? 800) / (46 + Array.from({ length: grid?.cols ?? 0 }, (_, c) => sheet?.widths[c] ?? 64).reduce((a, b) => a + b, 0));
  const sheet: SheetView | undefined = wb.sheets[Math.min(tab, wb.sheets.length - 1)];

  useEffect(() => { setSel(null); setTyping(null); }, [tab]);
  // after a cell is committed its input disappears; give the keyboard back to the grid
  useEffect(() => { if (typing === null && sel && document.activeElement === document.body) scroller.current?.focus({ preventScroll: true }); }, [typing, sel]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const grid = useMemo(() => {
    if (!sheet) return null;
    const rows = Math.max(MIN_ROWS, Math.min(sheet.totalRows, MAX_ROWS) + 1);
    const cols = Math.min(200, Math.max(MIN_COLS, sheet.totalCols + 1));
    const skip = new Set<string>(), span = new Map<string, { rs: number; cs: number }>();
    for (const m of sheet.merges) {
      span.set(`${m.r},${m.c}`, { rs: Math.min(m.rs, rows - m.r), cs: Math.min(m.cs, cols - m.c) });
      for (let r = m.r; r < m.r + m.rs; r++) for (let c = m.c; c < m.c + m.cs; c++) if (r !== m.r || c !== m.c) skip.add(`${r},${c}`);
    }
    return { rows, cols, skip, span };
  }, [sheet]);
  if (!sheet || !grid) return <p className="empty">This workbook has no sheets.</p>;

  const cellAt = (r: number, c: number) => sheet.rows[r]?.[c];
  const write = (value: string) => {
    if (!sel) return;
    const ref = `${colName(sel.c)}${sel.r + 1}`;
    if (value === (cellAt(sel.r, sel.c)?.v ?? "")) return;
    let doc = docs.current.get(sheet.path);
    if (!doc) { doc = parseXml(parts[sheet.path]!); docs.current.set(sheet.path, doc); }
    if (!setCellValue(doc, ref, value)) return;
    const row = (sheet.rows[sel.r] ??= []);
    row[sel.c] = { ...(row[sel.c] ?? { ref }), ref, v: value, right: /^[-+]?\d/.test(value.trim()) && Number.isFinite(Number(value)) };
    dirty.current = true; setMsg(""); bump((n) => n + 1);
  };
  const commit = (value: string) => { if (typing === null) return; setTyping(null); write(value); };
  const move = (dr: number, dc: number) => setSel((s) => (s ? { r: Math.max(0, Math.min(grid.rows - 1, s.r + dr)), c: Math.max(0, Math.min(grid.cols - 1, s.c + dc)) } : s));
  const save = async () => {
    try {
      if (typing !== null) commit(typing);
      setMsg(await saveCopy(file, saveXlsx(data, docs.current, parts), MIME.xlsx));
      dirty.current = false;
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not save."); }
  };

  const selCell = sel ? cellAt(sel.r, sel.c) : undefined;
  return (
    <>
      <div className="of-bar" role="toolbar" aria-label="Workbook">
        <ZoomBar zoom={zoom} setZoom={(z) => zoomAt(z)} fit={xlFit()} />
        {!editing ? <button className="btn" onClick={() => setEditing(true)}>Edit</button> : (
          <>
            <button className="btn primary" onClick={save} disabled={!dirty.current}>Save a copy</button>
            <button className="btn" onClick={() => { setEditing(false); setTyping(null); }}>Done</button>
          </>
        )}
      </div>
      {msg && <p aria-live="polite" className="saved">{msg}</p>}
      <p className="notice" role="note">{editing ? "Click a cell, then press Enter or double-click to change it. Typing over a formula replaces it with your value; other formulas are recalculated when the file is opened in Excel." : "Shows the values as last saved. Formulas, charts and pictures are not drawn."}</p>
      <div className="xl-wrap">
        <div className="xl-fx"><span className="xl-name">{sel ? `${colName(sel.c)}${sel.r + 1}` : ""}</span><span className="xl-fxv">{typing ?? selCell?.v ?? ""}</span></div>
        <div className="xl-scroll" ref={(el) => { scroller.current = el; setXlBox(el); }} tabIndex={0} onKeyDown={(e) => {
          if (!sel) return;
          if (typing !== null) {
            if (e.key === "Enter") { e.preventDefault(); commit(typing); move(1, 0); }
            else if (e.key === "Escape") setTyping(null);
            else if (e.key === "Tab") { e.preventDefault(); commit(typing); move(0, e.shiftKey ? -1 : 1); }
            return;
          }
          const k: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Tab: [0, e.shiftKey ? -1 : 1] };
          if (k[e.key]) { e.preventDefault(); move(...k[e.key]!); }
          else if (editing && (e.key === "Enter" || e.key === "F2")) { e.preventDefault(); selectAll.current = true; setTyping(selCell?.v ?? ""); }
          else if (editing && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); selectAll.current = false; setTyping(e.key); }
          else if (editing && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); write(""); }
        }}>
          <table className="xl" style={{ tableLayout: "fixed", zoom }}>
            <colgroup>
              <col style={{ width: 46 }} />
              {Array.from({ length: grid.cols }, (_, c) => <col key={c} style={{ width: sheet.widths[c] ?? 64 }} />)}
            </colgroup>
            <thead>
              <tr>
                <th className="xl-corner" />
                {Array.from({ length: grid.cols }, (_, c) => <th key={c} className={sel?.c === c ? "on" : ""}>{colName(c)}</th>)}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: grid.rows }, (_, r) => (
                <tr key={r} style={sheet.heights[r] ? { height: sheet.heights[r] } : undefined}>
                  <th className={sel?.r === r ? "on" : ""}>{r + 1}</th>
                  {Array.from({ length: grid.cols }, (_, c) => {
                    if (grid.skip.has(`${r},${c}`)) return null;
                    const cell = cellAt(r, c), sp = grid.span.get(`${r},${c}`), isSel = sel?.r === r && sel.c === c;
                    const style: CSSProperties = { background: cell?.bg, color: cell?.color, fontWeight: cell?.b ? 700 : undefined, fontStyle: cell?.i ? "italic" : undefined, textAlign: cell?.center ? "center" : cell?.right ? "right" : undefined };
                    return (
                      <td key={c} rowSpan={sp?.rs} colSpan={sp?.cs} style={style} className={isSel ? "sel" : ""}
                        onClick={() => { if (typing !== null && !isSel) commit(typing); setSel({ r, c }); }}
                        onDoubleClick={() => { if (editing) { selectAll.current = true; setTyping(cell?.v ?? ""); } }}>
                        {isSel && typing !== null
                          ? <input className="xl-in" autoFocus onFocus={(e) => (selectAll.current ? e.currentTarget.select() : e.currentTarget.setSelectionRange(99999, 99999))} value={typing} onChange={(e) => setTyping(e.target.value)} onBlur={() => commit(typing)} aria-label={`Cell ${colName(c)}${r + 1}`} />
                          : cell?.v}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="xl-tabs" role="tablist" aria-label="Sheets">
          {wb.sheets.map((s, i) => <button key={i} role="tab" aria-selected={i === tab} className={i === tab ? "on" : ""} onClick={() => setTab(i)}>{s.name}</button>)}
        </div>
      </div>
      {sheet.totalRows > MAX_ROWS && <p className="notice" role="note">Showing the first {MAX_ROWS.toLocaleString()} of {sheet.totalRows.toLocaleString()} rows. Saving keeps all of them.</p>}
    </>
  );
}

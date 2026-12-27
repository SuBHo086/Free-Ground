import { createContext, use, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { LINE_HEIGHT, startOf, type ShapeMark } from "../../../core/edit-ops";
import { boxOf, isLine, penPath, thin } from "../../../core/shapes";
import { fontInfo, styleFor } from "../../../core/font-list";
import { cssFamily, useFaces } from "./fontface";
import { ShapeView, strokeOf } from "./ShapeView";
import { WordLayer } from "./WordLayer";
import { shapeName } from "./ShapeBar";
import type { EMark, Editor } from "./useEditor";

// The marks of one page, drawn over the page, and the pointer handling to create, move, resize and type them.
// Positions are in PDF points (see core/edit-ops.ts); `scale` turns points into screen pixels.

/** The editor, handed to the pages this way so that a change redraws the editing layers only, not the pages under them. */
export const EditorContext = createContext<Editor | null>(null);

const DEFAULT_TEXT_W = 170;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

interface Geo { scale: number; ptW: number; ptH: number }
interface Drag { kind: "move" | "size" | 0 | 2; sx: number; sy: number; ox: number; oy: number; ow: number; oh: number; end: (putBack?: boolean) => void }

interface Pt { x: number; y: number }
const rect = (a: Pt, b: Pt) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
/** Shift: a line snaps to 45 degree steps, other shapes get equal sides. Stays on the page. */
function straight(a: Pt, b: Pt, line: boolean, geo: Geo): Pt {
  const dx = b.x - a.x, dy = b.y - a.y;
  const turn = line ? Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4) : 0;
  const ux = line ? Math.round(Math.cos(turn)) : Math.sign(dx) || 1, uy = line ? Math.round(Math.sin(turn)) : Math.sign(dy) || 1;
  const s = Math.min(Math.max(Math.abs(dx), Math.abs(dy)), ux ? (ux < 0 ? a.x : geo.ptW - a.x) : Infinity, uy ? (uy < 0 ? a.y : geo.ptH - a.y) : Infinity);
  return { x: a.x + ux * s, y: a.y + uy * s };
}

function MarkView({ m, editor, geo }: { m: EMark; editor: Editor; geo: Geo }) {
  const { scale, ptW, ptH } = geo;
  const box = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const drag = useRef<Drag | null>(null);
  const info = m.t === "text" || m.t === "replace" ? fontInfo(m.font) : undefined;
  useFaces((m.t === "text" || m.t === "replace") && info ? [[m.font, styleFor(info, !!m.bold, !!m.italic)]] : []); // re-draws once the font file is in
  const selected = editor.selectedId === m.id;
  const editing = editor.editingId === m.id;
  const interactive = editor.tool === "select";
  const heightPt = () => (m.t === "text" ? (box.current?.offsetHeight ?? 0) / scale : m.h);

  // The text box grows with what is typed.
  useEffect(() => {
    const a = area.current;
    if (!a) return;
    a.style.height = "auto";
    a.style.height = a.scrollHeight + "px";
  }, [editing, m.t === "text" ? m.text : "", m.w, scale, m.t === "text" ? m.size : 0]);
  useEffect(() => { if (editing) area.current?.focus(); }, [editing]);

  const down = (e: PointerEvent, kind: Drag["kind"]) => {
    if (m.t === "replace" && editor.tool === "words") { e.stopPropagation(); editor.select(m.id); editor.setWordEdit({ page: m.page, from: 0, to: 0, markId: m.id, text: m.text }); return; }
    if (!interactive || editing) return;
    e.stopPropagation();
    editor.select(m.id);
    if (m.t === "replace") return; // changed words stay where the old words were
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { kind, sx: e.clientX, sy: e.clientY, ox: m.x, oy: m.y, ow: m.w, oh: heightPt(), end: editor.beginGesture() };
    editor.gesture.current = () => { drag.current?.end(true); drag.current = null; };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const small = Math.min(4, 6 / scale); // zoomed in, smaller things can be made
    const dx = (e.clientX - d.sx) / scale, dy = (e.clientY - d.sy) / scale;
    if (d.kind === "move") editor.update(m.id, { x: clamp(d.ox + dx, 0, Math.max(0, ptW - m.w)), y: clamp(d.oy + dy, 0, Math.max(0, ptH - d.oh)) });
    else if (m.t === "shape" && typeof d.kind === "number") { // one end of a line or an arrow; the other end stays
      const q = m.pts!.map((v, i) => (i % 2 ? m.y + v * m.h : m.x + v * m.w)), i = d.kind, r = box.current!.parentElement!.getBoundingClientRect();
      const fixed = { x: q[2 - i]!, y: q[3 - i]! };
      let to = { x: clamp((e.clientX - r.left) / scale, 0, ptW), y: clamp((e.clientY - r.top) / scale, 0, ptH) };
      if (e.shiftKey) to = straight(fixed, to, true, geo);
      q[i] = to.x; q[i + 1] = to.y;
      editor.update(m.id, boxOf(q));
    } else if (m.t === "shape" && e.shiftKey && d.ow && d.oh) { // Shift keeps the proportions
      const k = clamp(Math.max((d.ow + dx) / d.ow, (d.oh + dy) / d.oh), small / Math.min(d.ow, d.oh), Math.min((ptW - d.ox) / d.ow, (ptH - d.oy) / d.oh));
      editor.update(m.id, { w: d.ow * k, h: d.oh * k });
    } else editor.update(m.id, m.t === "text" ? { w: clamp(d.ow + dx, 24, ptW - d.ox) } : { w: clamp(d.ow + dx, small, ptW - d.ox), h: clamp(d.oh + dy, small, ptH - d.oy) });
  };
  const up = () => { const d = drag.current; drag.current = null; editor.gesture.current = null; d?.end(); };

  const style: CSSProperties = { left: m.x * scale, top: m.y * scale, width: m.w * scale };
  if (m.t !== "text") style.height = m.h * scale;
  if (m.t === "cover") style.background = m.color;
  if (m.t === "replace") style.background = m.bg;
  if (m.t === "highlight") { style.background = m.color; style.opacity = 0.4; style.mixBlendMode = "multiply"; }

  const textStyle: CSSProperties | undefined = m.t === "text"
    ? { font: "inherit", fontFamily: cssFamily(m.font), fontSize: m.size * scale, lineHeight: LINE_HEIGHT, color: m.color, fontWeight: m.bold ? 700 : 400, fontStyle: m.italic ? "italic" : "normal", fontSynthesis: "none" }
    : undefined;

  const label = m.t === "text" ? "Text box" : m.t === "cover" ? "Cover patch" : m.t === "replace" ? `Changed words: ${m.text || "removed"}` : m.t === "shape" ? shapeName(m.shape) : "Highlight";
  const ends = m.t === "shape" && isLine(m.shape) ? m.pts! : null;
  return (
    <div
      ref={box}
      className={`ed-mark ed-${m.t}${ends ? " ed-ends" : ""}${selected ? " sel" : ""}${interactive ? " live" : ""}`}
      style={style}
      role="button"
      tabIndex={interactive ? 0 : -1}
      aria-label={label + (selected ? ", selected" : "")}
      onPointerDown={(e) => down(e, "move")}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={() => {
        if (m.t === "text" && interactive) { editor.select(m.id); editor.setEditing(m.id); }
        if (m.t === "replace") editor.setWordEdit({ page: m.page, from: 0, to: 0, markId: m.id, text: m.text });
      }}
      onKeyDown={(e) => { if (e.key === "Enter" && m.t === "text" && e.target === e.currentTarget) editor.setEditing(m.id); }}
    >
      {m.t === "text" && (editing ? (
        <textarea
          ref={area}
          className="ed-area"
          style={textStyle}
          value={m.text}
          placeholder="Type here"
          aria-label="Text box content"
          spellCheck={false}
          onChange={(e) => editor.update(m.id, { text: e.target.value })}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") (e.target as HTMLElement).blur(); }}
          onBlur={() => { editor.setEditing(null); if (!m.text.trim()) editor.remove(m.id, false); }}
        />
      ) : (
        <div className="ed-words" style={textStyle}>{m.text || " "}</div>
      ))}
      {m.t === "shape" && <ShapeView m={m} scale={scale} live={interactive} />}
      {m.t === "replace" && (
        // SVG text sits on its baseline, exactly like the saved PDF draws it.
        <svg className="ed-rep" aria-hidden="true">
          <text transform={`translate(${(startOf(m).x - m.x) * scale} ${(startOf(m).y - m.y) * scale}) rotate(${m.turn ?? 0})`} fill={m.color} style={{ fontFamily: cssFamily(m.font), fontSize: m.size * scale, fontWeight: m.bold ? 700 : 400, fontStyle: m.italic ? "italic" : "normal", fontSynthesis: "none" }}>{m.text}</text>
        </svg>
      )}
      {selected && interactive && ends && ([0, 2] as const).map((i) => (
        <span
          key={i}
          className="ed-handle ed-end"
          style={{ left: ends[i]! * m.w * scale, top: ends[i + 1]! * (m as ShapeMark).h * scale }}
          aria-hidden="true"
          onPointerDown={(e) => down(e, i)}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
      ))}
      {selected && interactive && !editing && !ends && m.t !== "replace" && (
        <span
          className="ed-handle"
          aria-hidden="true"
          onPointerDown={(e) => down(e, "size")}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
      )}
    </div>
  );
}

/** The editing layer of one page. */
export function EditPage({ page, geo }: { page: number; geo: Geo }) {
  const editor = use(EditorContext)!;
  const { scale, ptW, ptH } = geo;
  const layer = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number; pts?: number[] } | null>(null);
  const pen = useRef<SVGPathElement>(null);
  const stroke = useRef<number[]>([]);
  const frame = useRef(0);
  const style = editor.shapeNow;
  const shaping = editor.tool === "shape", drawing = shaping && style.shape === "pen";

  useEffect(() => { editor.layers.set(page, { el: layer.current!, scale, ptW, ptH }); return () => void editor.layers.delete(page); }, [editor.layers, page, scale, ptW, ptH]);

  // A quick stroke must not look like a flick to the browser: it would swallow the next tap to "stop the scrolling".
  useEffect(() => {
    const el = layer.current!;
    const mine = (e: TouchEvent) => { const t = e.target as Element; if (e.cancelable && !t.closest("textarea, input, button") && (el.hasAttribute("data-draw") || t.closest(".ed-shape, .ed-handle"))) e.preventDefault(); };
    el.addEventListener("touchstart", mine, { passive: false });
    return () => el.removeEventListener("touchstart", mine);
  }, []);

  const drop = () => { start.current = null; editor.gesture.current = null; setDraft(null); stroke.current = []; pen.current?.setAttribute("d", ""); };

  const point = (e: { clientX: number; clientY: number }) => {
    const r = layer.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / scale, 0, ptW), y: clamp((e.clientY - r.top) / scale, 0, ptH) };
  };
  const shapeBox = (a: Pt, e: PointerEvent) => {
    const line = isLine(style.shape), b = e.shiftKey ? straight(a, point(e), line, geo) : point(e);
    return line ? boxOf([a.x, a.y, b.x, b.y]) : rect(a, b);
  };

  const down = (e: PointerEvent) => {
    if (editor.tool === "select" || editor.tool === "words") {
      if (e.target === e.currentTarget) { editor.select(null); editor.setEditing(null); editor.setWordEdit(null); }
      return;
    }
    if (e.button) return;
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur?.();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const at = (start.current = point(e));
    editor.gesture.current = drop;
    if (drawing) { stroke.current = [at.x, at.y]; ink(); } else setDraft({ ...at, w: 0, h: 0 });
  };
  // The pen's line is drawn straight into the page, once per screen refresh, so it keeps up with the hand on slow phones.
  const ink = () => { frame.current ||= requestAnimationFrame(() => { frame.current = 0; if (stroke.current.length) pen.current?.setAttribute("d", penPath(stroke.current)); }); };
  const move = (e: PointerEvent) => {
    if (!start.current) return;
    if (!drawing) return setDraft(shaping ? shapeBox(start.current, e) : rect(start.current, point(e)));
    const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const c of all.length ? all : [e]) { const p = point(c); stroke.current.push(p.x, p.y); }
    ink();
  };
  const up = (e: PointerEvent) => {
    const s = start.current, q = stroke.current;
    drop();
    if (!s) return;
    if (drawing) {
      editor.add({ t: "shape", page, ...style, fill: "", ...boxOf(thin(q, 1.5 / scale)) });
      editor.select(null); // the pen stays on, ready for the next stroke
      return;
    }
    const r = rect(s, point(e)), least = Math.min(4, 6 / scale);
    if (shaping) {
      const b = shapeBox(s, e);
      if (Math.max(b.w, b.h) < least) return;
      editor.add({ t: "shape", page, ...style, ...b });
      editor.setTool("select");
      return;
    }
    if (editor.tool === "text") {
      const w = r.w < 8 && r.h < 8 ? DEFAULT_TEXT_W : Math.max(30, r.w);
      const id = editor.add({ t: "text", page, x: clamp(r.x, 0, Math.max(0, ptW - w)), y: r.y, w, text: "", size: 14, color: "#000000", font: "helvetica" });
      editor.setEditing(id);
      editor.setTool("select");
    } else if ((editor.tool === "cover" || editor.tool === "highlight") && r.w >= least && r.h >= least) {
      editor.add({ t: editor.tool, page, x: r.x, y: r.y, w: r.w, h: r.h, color: editor.tool === "cover" ? "#ffffff" : "#ffeb3b" });
      editor.setTool("select");
    }
  };

  return (
    <div
      ref={layer}
      className={`ed-layer tool-${editor.tool}`}
      style={{ touchAction: editor.tool === "select" || editor.tool === "words" ? "pan-x pan-y pinch-zoom" : "none" }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={drop}
      data-draw={editor.tool === "select" || editor.tool === "words" ? undefined : ""}
    >
      {editor.marks.filter((m) => m.page === page).map((m) => <MarkView key={m.id} m={m} editor={editor} geo={geo} />)}
      {editor.tool === "words" && <WordLayer editor={editor} page={page} geo={geo} />}
      {drawing && <svg className="ed-rep" aria-hidden="true"><g transform={`scale(${scale})`} opacity={style.opacity}><path ref={pen} {...strokeOf(style)} fill="none" /></g></svg>}
      {draft && shaping && <div className="ed-mark ed-shape" style={{ left: draft.x * scale, top: draft.y * scale }}><ShapeView m={{ t: "shape", page, ...style, ...draft }} scale={scale} live={false} /></div>}
      {draft && !shaping && <div className={`ed-draft ed-draft-${editor.tool}`} style={{ left: draft.x * scale, top: draft.y * scale, width: draft.w * scale, height: draft.h * scale }} />}
    </div>
  );
}

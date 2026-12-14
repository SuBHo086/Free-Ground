import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { LINE_HEIGHT } from "../../../core/edit-ops";
import { fontInfo, styleFor } from "../../../core/font-list";
import { cssFamily, useFaces } from "./fontface";
import { WordLayer } from "./WordLayer";
import type { EMark, Editor } from "./useEditor";

// The marks of one page, drawn over the page, and the pointer handling to create, move, resize and type them.
// Positions are in PDF points (see core/edit-ops.ts); `scale` turns points into screen pixels.

const DEFAULT_TEXT_W = 170;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

interface Geo { scale: number; ptW: number; ptH: number }
interface Drag { kind: "move" | "size"; sx: number; sy: number; ox: number; oy: number; ow: number; oh: number; end: () => void }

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
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.sx) / scale, dy = (e.clientY - d.sy) / scale;
    if (d.kind === "move") editor.update(m.id, { x: clamp(d.ox + dx, 0, Math.max(0, ptW - m.w)), y: clamp(d.oy + dy, 0, Math.max(0, ptH - d.oh)) });
    else editor.update(m.id, m.t === "text" ? { w: clamp(d.ow + dx, 24, ptW - d.ox) } : { w: clamp(d.ow + dx, 4, ptW - d.ox), h: clamp(d.oh + dy, 4, ptH - d.oy) });
  };
  const up = () => { const d = drag.current; drag.current = null; d?.end(); };

  const style: CSSProperties = { left: m.x * scale, top: m.y * scale, width: m.w * scale };
  if (m.t !== "text") style.height = m.h * scale;
  if (m.t === "cover") style.background = m.color;
  if (m.t === "replace") style.background = m.bg;
  if (m.t === "highlight") { style.background = m.color; style.opacity = 0.4; style.mixBlendMode = "multiply"; }

  const textStyle: CSSProperties | undefined = m.t === "text"
    ? { font: "inherit", fontFamily: cssFamily(m.font), fontSize: m.size * scale, lineHeight: LINE_HEIGHT, color: m.color, fontWeight: m.bold ? 700 : 400, fontStyle: m.italic ? "italic" : "normal", fontSynthesis: "none" }
    : undefined;

  const label = m.t === "text" ? "Text box" : m.t === "cover" ? "Cover patch" : m.t === "replace" ? `Changed words: ${m.text || "removed"}` : "Highlight";
  return (
    <div
      ref={box}
      className={`ed-mark ed-${m.t}${selected ? " sel" : ""}${interactive ? " live" : ""}`}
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
      {m.t === "replace" && (
        // SVG text sits on its baseline, exactly like the saved PDF draws it.
        <svg className="ed-rep" aria-hidden="true">
          <text x={0} y={(m.base - m.y) * scale} fill={m.color} style={{ fontFamily: cssFamily(m.font), fontSize: m.size * scale, fontWeight: m.bold ? 700 : 400, fontStyle: m.italic ? "italic" : "normal", fontSynthesis: "none" }}>{m.text}</text>
        </svg>
      )}
      {selected && interactive && !editing && m.t !== "replace" && (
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
export function EditPage({ editor, page, geo }: { editor: Editor; page: number; geo: Geo }) {
  const { scale, ptW, ptH } = geo;
  const layer = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const point = (e: PointerEvent) => {
    const r = layer.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / scale, 0, ptW), y: clamp((e.clientY - r.top) / scale, 0, ptH) };
  };
  const rect = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

  const down = (e: PointerEvent) => {
    if (editor.tool === "select" || editor.tool === "words") {
      if (e.target === e.currentTarget) { editor.select(null); editor.setEditing(null); editor.setWordEdit(null); }
      return;
    }
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    start.current = point(e);
    setDraft({ ...start.current, w: 0, h: 0 });
  };
  const move = (e: PointerEvent) => { if (start.current) setDraft(rect(start.current, point(e))); };
  const up = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    setDraft(null);
    if (!s) return;
    const r = rect(s, point(e));
    if (editor.tool === "text") {
      const w = r.w < 8 && r.h < 8 ? DEFAULT_TEXT_W : Math.max(30, r.w);
      const id = editor.add({ t: "text", page, x: clamp(r.x, 0, Math.max(0, ptW - w)), y: r.y, w, text: "", size: 14, color: "#000000", font: "helvetica" });
      editor.setEditing(id);
      editor.setTool("select");
    } else if ((editor.tool === "cover" || editor.tool === "highlight") && r.w >= 4 && r.h >= 4) {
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
      onPointerCancel={() => { start.current = null; setDraft(null); }}
    >
      {editor.marks.filter((m) => m.page === page).map((m) => <MarkView key={m.id} m={m} editor={editor} geo={geo} />)}
      {editor.tool === "words" && <WordLayer editor={editor} page={page} geo={geo} />}
      {draft && <div className={`ed-draft ed-draft-${editor.tool}`} style={{ left: draft.x * scale, top: draft.y * scale, width: draft.w * scale, height: draft.h * scale }} />}
    </div>
  );
}

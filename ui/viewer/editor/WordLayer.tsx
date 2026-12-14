import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Word } from "../../../core/mupdf";
import { matchFont } from "../../../core/match-font";
import type { Editor } from "./useEditor";

// The Edit words tool on one page: an outline on every word the PDF knows; tap one (or drag across a line with a
// mouse) to open the edit box with its text filled in. Positions are PDF points from the page's top-left.

interface Geo { scale: number; ptW: number; ptH: number }
const sameLine = (a: Word, b: Word) => Math.abs(a.base - b.base) < Math.max(2, a.size * 0.3);
const joinWords = (ws: Word[]) => ws.map((w) => w.text).join(" ");

/** The box around words from..to. */
export function unionBox(ws: Word[]): [number, number, number, number] {
  return [Math.min(...ws.map((w) => w.box[0])), Math.min(...ws.map((w) => w.box[1])), Math.max(...ws.map((w) => w.box[2])), Math.max(...ws.map((w) => w.box[3]))];
}

export function WordLayer({ editor, page, geo }: { editor: Editor; page: number; geo: Geo }) {
  const { scale } = geo;
  const pw = editor.pageWords.get(page);
  const words = pw?.state === "ready" ? pw.words : [];
  const drag = useRef<number | null>(null);
  const [hover, setHover] = useState<[number, number] | null>(null);
  useEffect(() => { editor.loadWords(page); }, [editor.loadWords, page]); // eslint-disable-line react-hooks/exhaustive-deps

  // Words already changed are hidden: their place now belongs to the change.
  const replaced = editor.marks.filter((m) => m.page === page && m.t === "replace");
  const isReplaced = (w: Word) => {
    const cx = (w.box[0] + w.box[2]) / 2, cy = (w.box[1] + w.box[3]) / 2;
    return replaced.some((m) => cx >= m.x && cx <= m.x + m.w && cy >= m.y && cy <= m.y + (m.t === "replace" ? m.h : 0));
  };
  const open = (from: number, to: number) => {
    const [a, b] = from <= to ? [from, to] : [to, from];
    editor.select(null);
    editor.setWordEdit({ page, from: a, to: b, text: joinWords(words.slice(a, b + 1)) });
  };
  const indexAt = (e: PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const i = el?.dataset.word;
    return i === undefined ? null : Number(i);
  };

  const edit = editor.wordEdit?.page === page ? editor.wordEdit : null;
  const chosen = edit && !edit.markId ? [edit.from, edit.to] : hover;

  return (
    <>
      {pw?.state === "loading" && <div className="ed-wnote" style={{ top: 8 }}>Finding the words…</div>}
      {pw?.state === "error" && <div className="ed-wnote err" style={{ top: 8 }}>{pw.message}</div>}
      {pw?.state === "ready" && words.length === 0 && <div className="ed-wnote" style={{ top: 8 }}>This page is a picture with no words to edit. Use Cover and Text instead.</div>}
      {words.map((w, i) => isReplaced(w) ? null : (
        <span
          key={i}
          data-word={i}
          className={`ed-wordbox${chosen && i >= Math.min(...chosen) && i <= Math.max(...chosen) ? " on" : ""}`}
          style={{ left: w.box[0] * scale, top: w.box[1] * scale, width: (w.box[2] - w.box[0]) * scale, height: (w.box[3] - w.box[1]) * scale }}
          role="button"
          tabIndex={0}
          aria-label={`Change "${w.text}"`}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (e.pointerType === "mouse") { drag.current = i; setHover([i, i]); (e.currentTarget as Element).releasePointerCapture?.(e.pointerId); }
          }}
          onPointerMove={(e) => {
            if (drag.current === null) return;
            const j = indexAt(e);
            if (j !== null && sameLine(words[drag.current]!, words[j]!)) setHover([drag.current, j]);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            const start = drag.current;
            drag.current = null;
            setHover(null);
            if (start === null) { open(i, i); return; } // touch: a tap
            const j = indexAt(e);
            open(start, j !== null && sameLine(words[start]!, words[j]!) ? j : start);
          }}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(i, i); } }}
        />
      ))}
      {edit && <WordEditBox editor={editor} words={words} geo={geo} />}
    </>
  );
}

/** The box where the new words are typed. Sits just under the words being changed. */
function WordEditBox({ editor, words, geo }: { editor: Editor; words: Word[]; geo: Geo }) {
  const e = editor.wordEdit!;
  const mark = e.markId ? editor.marks.find((m) => m.id === e.markId) : undefined;
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { area.current?.focus(); area.current?.select(); }, [e.markId, e.from]);
  const sel = mark?.t === "replace" ? null : words.slice(e.from, e.to + 1);
  const box = mark?.t === "replace" ? [mark.x, mark.y, mark.x + mark.w, mark.y + mark.h] : unionBox(sel!);
  const original = mark?.t === "replace" ? mark.original : joinWords(sel!);
  const canBefore = !mark && e.from > 0 && sameLine(words[e.from - 1]!, words[e.from]!);
  const canAfter = !mark && e.to < words.length - 1 && sameLine(words[e.to + 1]!, words[e.to]!);
  const grow = (from: number, to: number) => editor.setWordEdit({ ...e, from, to, text: joinWords(words.slice(from, to + 1)) });

  const done = () => {
    if (mark?.t === "replace") {
      if (e.text !== mark.text) { const end = editor.beginGesture(); editor.update(mark.id, { text: e.text }); end(); }
    } else if (sel && e.text !== original) {
      const first = sel[0]!;
      const [x0, y0, x1, y1] = unionBox(sel);
      const id = editor.add({
        t: "replace", page: e.page, x: x0, y: y0, w: x1 - x0, h: y1 - y0, base: first.base, text: e.text, original,
        size: first.size, color: first.color, bg: first.bg, pic: sel.some((w) => w.pic), font: matchFont(first.font, first), bold: first.bold, italic: first.italic,
      });
      editor.select(id);
    }
    editor.setWordEdit(null);
  };

  const width = Math.min(340, geo.ptW * geo.scale - 8);
  const left = Math.max(4, Math.min(box[0] * geo.scale, geo.ptW * geo.scale - width - 4));
  return (
    <div className="ed-wedit" style={{ left, top: box[3] * geo.scale + 6, width }} role="dialog" aria-label="Change these words"
      onPointerDown={(ev) => ev.stopPropagation()} onPointerUp={(ev) => ev.stopPropagation()}>
      <label className="ed-wlabel" htmlFor="ed-wtext">Change “{original.length > 40 ? original.slice(0, 40) + "…" : original}” to</label>
      <textarea id="ed-wtext" ref={area} className="text ed-wtext" rows={2} value={e.text} spellCheck={false}
        onChange={(ev) => editor.setWordEdit({ ...e, text: ev.target.value.replace(/\n/g, " ") })}
        onKeyDown={(ev) => { ev.stopPropagation(); if (ev.key === "Enter") { ev.preventDefault(); done(); } if (ev.key === "Escape") editor.setWordEdit(null); }} />
      {(canBefore || canAfter) && (
        <div className="ed-wgrow">
          <button className="btn ghost" disabled={!canBefore} onClick={() => grow(e.from - 1, e.to)}>‹ Add word before</button>
          <button className="btn ghost" disabled={!canAfter} onClick={() => grow(e.from, e.to + 1)}>Add word after ›</button>
        </div>
      )}
      <p className="muted ed-whint">Leave it empty to remove the words.</p>
      <div className="ed-wbtns">
        <button className="btn ghost" onClick={() => editor.setWordEdit(null)}>Cancel</button>
        <button className="btn primary" onClick={done}>Done</button>
      </div>
    </div>
  );
}

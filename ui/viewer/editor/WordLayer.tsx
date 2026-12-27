import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { Icon } from "../../icons";
import type { Word } from "../../../core/mupdf";
import { matchFont } from "../../../core/match-font";
import type { Editor } from "./useEditor";

// The Edit words tool on one page: an outline on every word the PDF knows; tap one (or drag across a line with a
// mouse) to open the edit box with its text filled in. Positions are PDF points from the page's top-left.

interface Geo { scale: number; ptW: number; ptH: number }
const sameLine = (a: Word, b: Word) => a.turn === b.turn && Math.abs(a.base - b.base) < Math.max(2, a.size * 0.3);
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
          onMouseDown={(e) => e.preventDefault()} // after a tap this comes last and would take the cursor out of the edit box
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
  const area = useRef<HTMLInputElement>(null);
  useEffect(() => { area.current?.focus({ preventScroll: true }); area.current?.select(); }, [e.markId, e.from]);
  const sel = mark?.t === "replace" ? null : words.slice(e.from, e.to + 1);
  const box = mark?.t === "replace" ? [mark.x, mark.y, mark.x + mark.w, mark.y + mark.h] : unionBox(sel!);
  const original = mark?.t === "replace" ? mark.original : joinWords(sel!);
  const canBefore = !mark && e.from > 0 && sameLine(words[e.from - 1]!, words[e.from]!);
  const canAfter = !mark && e.to < words.length - 1 && sameLine(words[e.to + 1]!, words[e.to]!);
  const grow = (from: number, to: number) => editor.setWordEdit({ ...e, from, to, text: joinWords(words.slice(from, to + 1)) });

  const done = (text = e.text) => {
    if (mark?.t === "replace") {
      if (text !== mark.text) { const end = editor.beginGesture(); editor.update(mark.id, { text }); end(); }
    } else if (sel && text !== original) {
      const first = sel[0]!;
      const [x0, y0, x1, y1] = unionBox(sel);
      const id = editor.add({
        t: "replace", page: e.page, x: x0, y: y0, w: x1 - x0, h: y1 - y0, base: first.base, turn: first.turn, text, original,
        size: first.size, color: first.color, bg: first.bg, pic: sel.some((w) => w.pic), font: matchFont(first.font, first), bold: first.bold, italic: first.italic,
      });
      editor.select(id);
    }
    editor.setWordEdit(null);
  };

  // Under the words, or above them when there is no room below; always inside the part of the page that is on screen.
  const me = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0, width: 300 });
  const [x0, y0, , y1] = box.map((v) => v * geo.scale) as [number, number, number, number];
  useLayoutEffect(() => {
    const view = me.current!.closest(".pv-scroll")!, v = view.getBoundingClientRect(), page = me.current!.offsetParent!.getBoundingClientRect();
    const h = me.current!.offsetHeight, width = Math.min(300, view.clientWidth - 16);
    const minX = v.left - page.left + 8, minY = v.top - page.top + 8, maxY = minY + view.clientHeight - 16 - h;
    const top = y1 + 6 <= maxY ? y1 + 6 : y0 - 6 - h >= minY ? y0 - 6 - h : Math.max(minY, maxY);
    setPos({ width, top, left: Math.max(minX, Math.min(x0, minX + view.clientWidth - 16 - width)) });
  }, [e.markId, x0, y0, y1]);
  useEffect(() => { // the phone keyboard has opened: bring the box and its words up above it
    const view = me.current!.closest(".pv-scroll")!;
    const seen = new ResizeObserver(() => {
      const low = Math.max(me.current!.getBoundingClientRect().bottom, me.current!.offsetParent!.getBoundingClientRect().top + y1);
      view.scrollTop += Math.max(0, low + 8 - view.getBoundingClientRect().top - view.clientHeight);
    });
    seen.observe(view);
    return () => seen.disconnect();
  }, [y1]);
  const grab = useRef<[number, number] | null>(null); // moving the box by its title
  return (
    <div ref={me} className="ed-wedit" style={pos} role="dialog" aria-label="Change these words"
      onPointerDown={(ev) => ev.stopPropagation()} onPointerUp={(ev) => ev.stopPropagation()}>
      <div className="ed-wtop" title="Drag to move"
        onPointerDown={(ev) => { if ((ev.target as Element).closest("button")) return; ev.preventDefault(); grab.current = [ev.clientX - pos.left, ev.clientY - pos.top]; ev.currentTarget.setPointerCapture(ev.pointerId); }}
        onPointerMove={(ev) => { const g = grab.current; if (g) setPos((q) => ({ ...q, left: ev.clientX - g[0], top: ev.clientY - g[1] })); }}
        onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }}>
        <label className="ed-wlabel" htmlFor="ed-wtext">Change “{original.length > 40 ? original.slice(0, 40) + "…" : original}”</label>
        <button className="ed-wx" aria-label="Cancel" title="Cancel (Esc)" onClick={() => editor.setWordEdit(null)}><Icon name="close" size={16} /></button>
      </div>
      <div className="ed-wrow">
        <input id="ed-wtext" ref={area} className="text ed-wtext" value={e.text} spellCheck={false} autoComplete="off" enterKeyHint="done"
          onChange={(ev) => editor.setWordEdit({ ...e, text: ev.target.value })}
          onKeyDown={(ev) => { ev.stopPropagation(); if (ev.key === "Enter") { ev.preventDefault(); done(); } if (ev.key === "Escape") editor.setWordEdit(null); }} />
        <button className="btn primary ed-wok" aria-label="Done" title="Done (Enter)" onClick={() => done()}><Icon name="check" size={20} /></button>
      </div>
      <div className="ed-wmore">
        {(canBefore || canAfter) && <>
          <button disabled={!canBefore} title="Also change the word before" onClick={() => grow(e.from - 1, e.to)}>‹ Word before</button>
          <button disabled={!canAfter} title="Also change the word after" onClick={() => grow(e.from, e.to + 1)}>Word after ›</button>
        </>}
        <button className="ed-wdel" onClick={() => done("")}>Remove</button>
      </div>
    </div>
  );
}

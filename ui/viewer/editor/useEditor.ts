import { useCallback, useEffect, useRef, useState } from "react";
import type { FontFamily, Mark } from "../../../core/edit-ops";
import { type Shape, type ShapeStyle } from "../../../core/shapes";
import { runTool } from "../../../core/run";
import { NOT_SAVED } from "../../save";
import { okToLeave } from "../../nav";
import { saveWithPrefs } from "../../saveAs";
import { useHistory } from "./history";
import { keepShape, lastShape } from "./palette";
import { startMupdf, type MupdfClient } from "../../../core/mupdf-client";
import type { Word } from "../../../core/mupdf";

export type Tool = "select" | "words" | "text" | "cover" | "highlight" | "shape";
/** The words of one page for the Edit words tool: still loading, ready, or failed. */
export type PageWords = { state: "loading" } | { state: "ready"; words: Word[] } | { state: "error"; message: string };
/** The words being changed in the edit box: a new change (page + word range) or an existing one (markId). */
export interface WordEdit { page: number; from: number; to: number; markId?: string; text: string }
export type EMark = Mark & { id: string };
export type NewMark = Mark extends infer M ? (M extends Mark ? Omit<M, "id"> : never) : never;
export interface Patch { x?: number; y?: number; w?: number; h?: number; text?: string; size?: number; color?: string; font?: FontFamily; bold?: boolean; italic?: boolean; pts?: number[] }
/** A page's editing layer on screen: paste uses it to land where the person is looking. */
export interface Layer { el: HTMLElement; scale: number; ptW: number; ptH: number }

const uid = () => (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2));
const ARROWS: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);

/** Everything the editor remembers: the marks, what is selected, undo history, and saving. Nothing is stored anywhere. */
export function useEditor(file: File | null) {
  const h = useHistory<EMark[]>([]);
  // The history's functions never change between renders; the object around them does. Depend on the functions.
  const { get: getMarks, set: setMarks, checkpoint, discardCheckpoint, undo: undoH, redo: redoH, reset: resetH } = h;
  const [active, setActive] = useState(false);
  const [tool, setTool] = useState<Tool>("select");
  const [selectedId, select] = useState<string | null>(null);
  const [editingId, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const saved = useRef<EMark[]>(h.value); // the marks as they were when last saved
  // Edit words: MuPDF reads each page's words, once, the first time the tool is used on this file.
  const engine = useRef<{ client: MupdfClient; ready: Promise<unknown> } | null>(null);
  const [pageWords, setPageWords] = useState<Map<number, PageWords>>(new Map());
  const [wordEdit, setWordEdit] = useState<WordEdit | null>(null);
  const stopEngine = useCallback(() => { engine.current?.client.close(); engine.current = null; setPageWords(new Map()); setWordEdit(null); }, []);
  const loadWords = useCallback((page: number) => {
    if (!file) return;
    setPageWords((m) => {
      if (m.has(page)) return m;
      if (!engine.current) {
        const client = startMupdf();
        engine.current = { client, ready: file.arrayBuffer().then((b) => client.open(new Uint8Array(b))) };
      }
      const e = engine.current;
      void e.ready.then(() => e.client.words(page)).then(
        (r) => setPageWords((n) => new Map(n).set(page, { state: "ready", words: r.words })),
        (err: Error) => setPageWords((n) => new Map(n).set(page, { state: "error", message: err.message })),
      );
      return new Map(m).set(page, { state: "loading" });
    });
  }, [file]);
  const marks = h.value;
  const [style, setStyle] = useState(lastShape); // the next shape is drawn like the last one, also next time
  useEffect(() => keepShape(style), [style]);
  const [shapesOpen, setShapesOpen] = useState(false); // the row of shapes: only toolbar buttons open and close it, so the page never jumps under the pointer
  const clip = useRef<{ mark: EMark; pasted: number } | null>(null); // our own clipboard: memory only, other apps never see it
  const [canPaste, setCanPaste] = useState(false);
  const layers = useRef(new Map<number, Layer>()).current;
  const dirty = marks.length > 0 && marks !== saved.current;

  const add = useCallback((m: NewMark): string => {
    const id = uid();
    checkpoint();
    setMarks([...getMarks(), { ...m, id } as EMark]);
    select(id);
    setMessage(null);
    return id;
  }, [checkpoint, setMarks, getMarks]);

  const update = useCallback((id: string, patch: Patch) => {
    setMarks(getMarks().map((m) => (m.id === id ? ({ ...m, ...patch } as EMark) : m)));
  }, [setMarks, getMarks]);

  /** Change a setting of a mark. Quick changes to the same setting (a slider, held arrow keys) are one undo step. */
  const tweaked = useRef({ key: "", at: 0 });
  const tweak = useCallback((id: string, patch: Patch & Partial<ShapeStyle>, what = Object.keys(patch).join()) => {
    const key = id + what, at = Date.now();
    if (key !== tweaked.current.key || at - tweaked.current.at > 800) checkpoint();
    tweaked.current = { key, at };
    update(id, patch as Patch);
  }, [checkpoint, update]);

  const remove = useCallback((id: string, record = true) => {
    if (record) checkpoint();
    setMarks(getMarks().filter((m) => m.id !== id));
    select((s) => (s === id ? null : s));
  }, [checkpoint, setMarks, getMarks]);

  /** Call before a drag or a typing session. The function it returns ends it (true: puts everything back), and drops the undo step if nothing changed. */
  const beginGesture = useCallback(() => {
    const before = getMarks();
    checkpoint();
    return (putBack = false) => { if (putBack) setMarks(before); if (getMarks() === before) discardCheckpoint(); };
  }, [checkpoint, discardCheckpoint, getMarks, setMarks]);
  const gesture = useRef<(() => void) | null>(null); // stops the drawing or dragging that is going on, as if it never began

  const picked = marks.find((m) => m.id === selectedId);
  const pickedShape = picked?.t === "shape" ? picked : undefined;
  /** The settings on show: the selected shape's, or those of the next shape. */
  const shapeNow: ShapeStyle = pickedShape ?? style;
  const setShape = useCallback((patch: Partial<ShapeStyle>) => {
    setStyle((s) => ({ ...s, ...patch }));
    if (pickedShape) tweak(pickedShape.id, patch);
  }, [pickedShape, tweak]);
  const pickShape = useCallback((shape: Shape) => { select(null); setStyle((s) => ({ ...s, shape })); setTool("shape"); setShapesOpen(true); }, []);
  const pickTool = useCallback((t: Tool) => { setTool(t); setShapesOpen(false); }, []);

  /** Put a copy of a mark on the page being looked at: beside the original if that is in view, else in the middle of the view. */
  const place = useCallback((m: EMark, nth: number) => {
    let best: { page: number; l: Layer; x: number; y: number; X: number; Y: number } | null = null, most = 0;
    for (const [page, l] of layers) {
      const view = l.el.closest(".pv-scroll")?.getBoundingClientRect(), r = l.el.getBoundingClientRect();
      if (!view) continue;
      const x = Math.max(r.left, view.left), y = Math.max(r.top, view.top), X = Math.min(r.right, view.right), Y = Math.min(r.bottom, view.bottom);
      const area = Math.max(0, X - x) * Math.max(0, Y - y);
      if (area > most) { most = area; best = { page, l, x: (x - r.left) / l.scale, y: (y - r.top) / l.scale, X: (X - r.left) / l.scale, Y: (Y - r.top) / l.scale }; }
    }
    if (!best) return;
    const { ptW, ptH, scale } = best.l;
    const h = m.t === "text" ? m.size * 1.2 : m.h;
    let x = m.x + (16 * nth) / scale, y = m.y + (16 * nth) / scale;
    if (best.page !== m.page || x > best.X || y > best.Y || x + m.w < best.x || y + h < best.y) { x = (best.x + best.X - m.w) / 2; y = (best.y + best.Y - h) / 2; }
    const { id: _id, ...copy } = m;
    add({ ...copy, page: best.page, x: Math.max(0, Math.min(x, ptW - m.w)), y: Math.max(0, Math.min(y, ptH - h)) } as NewMark);
    setTool("select");
  }, [add, layers]);
  const canCopy = !!picked && picked.t !== "replace"; // changed words belong to their place in the text
  const copy = useCallback(() => { if (picked && canCopy) { clip.current = { mark: picked, pasted: 0 }; setCanPaste(true); } }, [picked, canCopy]);
  const paste = useCallback(() => { if (clip.current) place(clip.current.mark, ++clip.current.pasted); }, [place]);
  const duplicate = useCallback(() => { if (picked && canCopy) place(picked, 1); }, [picked, canCopy, place]);

  const undo = useCallback(() => { undoH(); select(null); setEditing(null); }, [undoH]);
  const redo = useCallback(() => { redoH(); select(null); setEditing(null); }, [redoH]);

  const reset = useCallback(() => {
    resetH([]);
    saved.current = getMarks();
    select(null); setEditing(null); setMessage(null); setTool("select");
    setShapesOpen(false); clip.current = null; setCanPaste(false);
  }, [resetH, getMarks]);

  // A different file: start clean.
  useEffect(() => { reset(); setActive(false); stopEngine(); }, [file, reset, stopEngine]);
  useEffect(() => stopEngine, [stopEngine]); // close the engine when the reader closes

  /** Leave edit mode. Asks first if there are unsaved changes. */
  const exit = useCallback((): boolean => {
    if (!okToLeave()) return false;
    reset();
    setActive(false);
    stopEngine();
    return true;
  }, [reset, stopEngine]);

  const save = useCallback(async () => {
    if (!file || marks.length === 0 || saving) return;
    setSaving(true);
    setMessage(null);
    const sent = marks;
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const out = await runTool("edit-pdf", [{ name: file.name, data }], { marks: sent.map(({ id: _id, ...m }) => m) }, () => {}).promise;
      const r = out[0]!;
      const text = await saveWithPrefs(file.name, r.data, "application/pdf");
      if (text !== NOT_SAVED) saved.current = sent;
      setMessage({ text: text + (r.note ? " " + r.note : ""), error: false });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : "Could not save.", error: true });
    } finally {
      setSaving(false);
    }
  }, [file, marks, saving]);

  // Keyboard: Ctrl+Z / Ctrl+Y undo and redo, Ctrl+C / X / V / D copy, cut, paste and duplicate, arrows nudge, Delete removes, Esc goes back to Select.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !typing(e.target) && (k === "z" || k === "y")) {
        e.preventDefault();
        if (k === "y" || e.shiftKey) redo(); else undo();
      } else if ((e.ctrlKey || e.metaKey) && !typing(e.target) && ((k === "v" && canPaste) || (canCopy && /^[cxd]$/.test(k)))) {
        e.preventDefault();
        if (k === "v") paste(); else if (k === "d") duplicate(); else { copy(); if (k === "x") remove(selectedId!); }
      } else if (!typing(e.target) && canCopy && ARROWS[k]) {
        e.preventDefault();
        const by = e.shiftKey ? 10 : 1, [dx, dy] = ARROWS[k];
        tweak(selectedId!, { x: Math.max(0, picked!.x + dx * by), y: Math.max(0, picked!.y + dy * by) }, "nudge");
      } else if (!typing(e.target) && (k === "delete" || k === "backspace") && selectedId) {
        e.preventDefault();
        remove(selectedId);
      } else if (k === "escape" && !typing(e.target)) {
        if (wordEdit) setWordEdit(null); else if (tool !== "select") setTool("select"); else select(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, selectedId, tool, undo, redo, remove, wordEdit, canPaste, canCopy, copy, paste, duplicate, tweak, picked]);

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return {
    active, setActive, tool, setTool, marks, selectedId, select, editingId, setEditing,
    add, update, tweak, remove, beginGesture, gesture, shapeNow, setShape, pickShape, pickTool, shapesOpen, copy, paste, duplicate, canCopy, canPaste, picked, layers, undo, redo, canUndo: h.canUndo, canRedo: h.canRedo,
    save, saving, message, dirty, exit,
    pageWords, loadWords, wordEdit, setWordEdit,
  };
}
export type Editor = ReturnType<typeof useEditor>;

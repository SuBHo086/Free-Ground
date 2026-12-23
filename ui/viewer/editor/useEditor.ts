import { useCallback, useEffect, useRef, useState } from "react";
import type { FontFamily, Mark } from "../../../core/edit-ops";
import { runTool } from "../../../core/run";
import { NOT_SAVED } from "../../save";
import { okToLeave } from "../../nav";
import { saveWithPrefs } from "../../saveAs";
import { useHistory } from "./history";
import { startMupdf, type MupdfClient } from "../../../core/mupdf-client";
import type { Word } from "../../../core/mupdf";

export type Tool = "select" | "words" | "text" | "cover" | "highlight";
/** The words of one page for the Edit words tool: still loading, ready, or failed. */
export type PageWords = { state: "loading" } | { state: "ready"; words: Word[] } | { state: "error"; message: string };
/** The words being changed in the edit box: a new change (page + word range) or an existing one (markId). */
export interface WordEdit { page: number; from: number; to: number; markId?: string; text: string }
export type EMark = Mark & { id: string };
export type NewMark = Mark extends infer M ? (M extends Mark ? Omit<M, "id"> : never) : never;
export interface Patch { x?: number; y?: number; w?: number; h?: number; text?: string; size?: number; color?: string; font?: FontFamily; bold?: boolean; italic?: boolean }

const uid = () => (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2));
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

  const remove = useCallback((id: string, record = true) => {
    if (record) checkpoint();
    setMarks(getMarks().filter((m) => m.id !== id));
    select((s) => (s === id ? null : s));
  }, [checkpoint, setMarks, getMarks]);

  /** Call before a drag or a typing session. The function it returns ends it, and drops the undo step if nothing changed. */
  const beginGesture = useCallback(() => {
    const before = getMarks();
    checkpoint();
    return () => { if (getMarks() === before) discardCheckpoint(); };
  }, [checkpoint, discardCheckpoint, getMarks]);

  const undo = useCallback(() => { undoH(); select(null); setEditing(null); }, [undoH]);
  const redo = useCallback(() => { redoH(); select(null); setEditing(null); }, [redoH]);

  const reset = useCallback(() => {
    resetH([]);
    saved.current = getMarks();
    select(null); setEditing(null); setMessage(null); setTool("select");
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

  // Keyboard: Ctrl+Z / Ctrl+Y undo and redo, Delete removes the selected mark, Esc goes back to Select.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !typing(e.target) && (k === "z" || k === "y")) {
        e.preventDefault();
        if (k === "y" || e.shiftKey) redo(); else undo();
      } else if (!typing(e.target) && (k === "delete" || k === "backspace") && selectedId) {
        e.preventDefault();
        remove(selectedId);
      } else if (k === "escape" && !typing(e.target)) {
        if (wordEdit) setWordEdit(null); else if (tool !== "select") setTool("select"); else select(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, selectedId, tool, undo, redo, remove, wordEdit]);

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return {
    active, setActive, tool, setTool, marks, selectedId, select, editingId, setEditing,
    add, update, remove, beginGesture, undo, redo, canUndo: h.canUndo, canRedo: h.canRedo,
    save, saving, message, dirty, exit,
    pageWords, loadWords, wordEdit, setWordEdit,
  };
}
export type Editor = ReturnType<typeof useEditor>;

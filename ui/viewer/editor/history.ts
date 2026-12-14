import { useCallback, useReducer, useRef } from "react";

/**
 * A value with undo and redo. `set` changes it; `checkpoint` remembers the current value BEFORE a change you are about
 * to make (so one drag or one typing session is one undo step). Values are replaced, never changed in place.
 */
export function useHistory<T>(initial: T) {
  const value = useRef(initial);
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  const get = useCallback(() => value.current, []);
  const set = useCallback((v: T) => { value.current = v; redraw(); }, []);
  const checkpoint = useCallback(() => {
    past.current.push(value.current);
    if (past.current.length > 100) past.current.shift();
    future.current = [];
    redraw();
  }, []);
  const discardCheckpoint = useCallback(() => { past.current.pop(); redraw(); }, []);
  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (prev === undefined) return;
    future.current.push(value.current);
    value.current = prev;
    redraw();
  }, []);
  const redo = useCallback(() => {
    const next = future.current.pop();
    if (next === undefined) return;
    past.current.push(value.current);
    value.current = next;
    redraw();
  }, []);
  const reset = useCallback((v: T) => { value.current = v; past.current = []; future.current = []; redraw(); }, []);

  return { value: value.current, get, set, checkpoint, discardCheckpoint, undo, redo, reset, canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}

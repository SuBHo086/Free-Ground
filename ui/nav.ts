import { useEffect, useRef } from "react";

// One rule for "Back" everywhere: go back to the page you came from, as you left it (same place on the page, same files
// open), and never throw away unsaved changes without asking.
// The browser's own history does the going. Each page in it carries its number (history.state.fg), so Back, Forward and
// tapping a link to a page you were just on are never confused with each other.

interface Entry { y: number; files: File[] }
const inBrowser = typeof history !== "undefined";
let cur: number = (inBrowser && history.state?.fg) || 0;
let pages: (Entry | undefined)[] = [];
if (inBrowser && history.state?.fg === undefined) history.replaceState({ fg: 0 }, "");

export const canGoBack = () => cur > 0;

/** Back one page; with nothing to go back to, go to `fallback` (the home screen unless told otherwise). */
export function goBack(fallback = "#/") {
  if (canGoBack()) { leaving = true; history.back(); }
  else location.hash = fallback;
}

/** Go to a page in place of this one (it will not be in the Back list). For redirects such as "PDFs open in the reader". */
export function replaceHash(h: string) {
  pages[cur] = undefined;
  history.replaceState({ fg: cur }, "", h);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/**
 * Called on every page change with the page's number (undefined = a new page, reached by a link).
 * Returns where to scroll to when it was a step back or forward, or null for a page that starts at the top.
 */
export function onNavigate(index: number | undefined, scrollY: number): number | null {
  if (index === cur) return null; // a replace
  if (index === undefined) {
    pages[cur] = { files: [], ...pages[cur], y: scrollY };
    pages.length = ++cur; // the pages that were ahead are gone, and their files with them
    return null;
  }
  pages[cur] = { files: [], ...pages[cur], y: scrollY };
  cur = index;
  return pages[cur]?.y ?? 0;
}

// ---- The files open on a page, so coming Back finds them. Memory only, and only for the few latest pages. ----
const KEEP = 4;
export function keepFiles(files: File[]) {
  pages[cur] = { y: 0, ...pages[cur], files };
  for (let i = 0; i <= cur - KEEP; i++) if (pages[i]) pages[i]!.files = [];
}
export const keptFiles = (): File[] => pages[cur]?.files ?? [];
/** Remember this screen's files for Back. */
export function useKeepFiles(files: File[]) {
  useEffect(() => keepFiles(files)); // after every draw: it only stores a reference
}

// ---- Things open on top of a page (Reading mode, editing, search, a sheet): Back closes the newest one and the page stays. ----
let layers: (() => void)[] = [];
let leaving = false; // our own Back and Close buttons mean the page itself
export function addLayer(close: () => void) {
  layers.push(close);
  return () => { layers = layers.filter((l) => l !== close); };
}
/** Closes the newest one; false when there is none. */
export function closeTopLayer(): boolean {
  const close = layers.at(-1);
  close?.();
  return !!close;
}
/** While `open`, Back (the phone's or the browser's) runs `close` instead of leaving the page. */
export function useBackCloses(open: boolean, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => (open ? addLayer(() => latest.current()) : undefined), [open]);
}

// ---- Unsaved changes ----
let dirty: (() => boolean) | null = null;
/** While this screen is open, ask before leaving it whenever `isDirty` says there is something to lose. */
export function useLeaveGuard(isDirty: () => boolean) {
  useEffect(() => { dirty = isDirty; return () => { dirty = null; }; });
}
/** True when nothing would be lost, or the person said to leave anyway (then it is not asked a second time). */
export function okToLeave(): boolean {
  if (!dirty?.()) return true;
  if (!window.confirm("Leave without saving? Your changes will be lost.")) return false;
  dirty = null;
  return true;
}

let undoing = false; // the page change we are taking back ourselves
/** The page address changed. False = the person chose to stay, and the address is being put back: do nothing. */
export function mayNavigate(): boolean {
  if (undoing) { undoing = false; return false; }
  const to: number | undefined = history.state?.fg;
  const direct = leaving;
  leaving = false;
  const closed = !direct && to !== undefined && to < cur && closeTopLayer();
  if (!closed && (to === cur || okToLeave())) return true;
  undoing = true;
  history.go(to === undefined ? -1 : cur - to);
  return false;
}
/** After onNavigate: give a new page its number. */
export const numberPage = () => { if (history.state?.fg !== cur) history.replaceState({ fg: cur }, ""); };

/** Test helper: forget everything. */
export const resetNav = () => { cur = 0; pages = []; layers = []; };

/** Scroll to `y` once the page has had time to draw (lazy screens appear a moment after the change). */
export function restoreScroll(y: number) {
  for (const ms of [0, 80, 250, 600]) setTimeout(() => window.scrollTo(0, y), ms);
}

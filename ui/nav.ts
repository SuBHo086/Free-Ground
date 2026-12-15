// One rule for "Back" everywhere: go back to the page you came from, as you left it (same place on the page).
// The browser's own history does the going; this file only remembers where each page was scrolled to, and whether
// there is anywhere to go back to inside the app (a fresh start has nothing: there Back leaves the app or goes home).

interface Entry { hash: string; y: number }
let stack: Entry[] = [{ hash: (typeof location !== "undefined" && location.hash) || "#/", y: 0 }];
const norm = (h: string) => h || "#/";

export const canGoBack = () => stack.length > 1;

/** Back one page; with nothing to go back to, go to `fallback` (the home screen unless told otherwise). */
export function goBack(fallback = "#/") {
  if (canGoBack()) history.back();
  else location.hash = fallback;
}

/** Go to a page in place of this one (it will not be in the Back list). For redirects such as "PDFs open in the reader". */
export function replaceHash(h: string) {
  stack[stack.length - 1] = { hash: h, y: 0 };
  location.replace(h);
}

/**
 * Called on every page change. Says whether it was a step back (then where the earlier page was scrolled to)
 * or a step forward (then the new page starts at the top, which is null here).
 */
export function onNavigate(raw: string, scrollY: number): number | null {
  const h = norm(raw);
  const top = stack[stack.length - 1]!;
  if (h === top.hash) return null; // a replace, or the same page again
  top.y = scrollY;
  const prev = stack[stack.length - 2];
  if (prev && prev.hash === h) {
    stack.pop();
    return prev.y;
  }
  stack.push({ hash: h, y: 0 });
  return null;
}

/** Test helper: forget everything. */
export const resetNav = (h = "#/") => void (stack = [{ hash: h, y: 0 }]);

/** Scroll to `y` once the page has had time to draw (lazy screens appear a moment after the change). */
export function restoreScroll(y: number) {
  for (const ms of [0, 80, 250, 600]) setTimeout(() => window.scrollTo(0, y), ms);
}

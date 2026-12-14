import { flushSync } from "react-dom";

// Day/night: follows the device until the user presses the button, then remembers that one choice (localStorage).
export type Theme = "light" | "dark";
const KEY = "freeground.theme";
const darkQuery = () => matchMedia("(prefers-color-scheme: dark)");

export const storedTheme = (): Theme | null => {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null; // storage blocked: just follow the device
  }
};
export const initialTheme = (): Theme => storedTheme() ?? (darkQuery().matches ? "dark" : "light");

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
  syncBrowserBar();
  window.dispatchEvent(new CustomEvent<Theme>("fg-theme", { detail: t })); // keeps the header button and Settings in step
}

/** Phone browser bar colour: the accent by day, the page colour by night. */
export function syncBrowserBar() {
  const dark = document.documentElement.dataset.theme === "dark";
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#1a1613" : accent || "#65419c");
}

/** Back to following the device's light/dark setting. */
export function followDevice(set: (t: Theme) => void) {
  try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
  const t: Theme = darkQuery().matches ? "dark" : "light";
  set(t);
  applyTheme(t);
}

/** Calls back when the device switches light/dark, but only while the user has not picked a theme. */
export function onDeviceThemeChange(cb: (t: Theme) => void): () => void {
  const q = darkQuery();
  const on = () => { if (!storedTheme()) cb(q.matches ? "dark" : "light"); };
  q.addEventListener("change", on);
  return () => q.removeEventListener("change", on);
}

/**
 * Switch theme with a wave: the new colours spread out in a circle from (x, y).
 * Uses the browser's View Transitions; falls back to an instant switch where unsupported or when the user prefers less motion.
 */
export function switchTheme(next: Theme, set: (t: Theme) => void, x: number, y: number) {
  try { localStorage.setItem(KEY, next); } catch { /* not remembered, still switches */ }
  const commit = () => {
    flushSync(() => set(next));
    applyTheme(next);
  };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  if (!doc.startViewTransition || reduce) return commit();

  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  doc.startViewTransition(commit).ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 650, easing: "cubic-bezier(.45,.05,.2,1)", pseudoElement: "::view-transition-new(root)" },
    );
  }).catch(() => { /* animation skipped, theme already switched */ });
}

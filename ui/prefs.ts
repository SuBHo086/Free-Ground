import { defaultNaming, type NamingMode, type NamingPrefs } from "../core/naming";

// The only thing we ever store: the user's naming preference, on this device. Never any file.
const KEY = "freeground.naming";
const MODES: NamingMode[] = ["suffix", "replace", "custom"];

export function loadNaming(): NamingPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (p && MODES.includes(p.mode) && typeof p.suffix === "string" && typeof p.custom === "string") return p;
  } catch {
    /* unreadable or blocked storage: use defaults */
  }
  return defaultNaming;
}

export function saveNaming(p: NamingPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage blocked: the choice just won't be remembered */
  }
}

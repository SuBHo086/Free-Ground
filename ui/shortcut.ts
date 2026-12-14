// The quick-menu shortcut (Windows app): turning a key press into a shortcut, and refusing combinations that
// would break everyday keys. A global shortcut takes the keys away from every other program, so the rules are strict.

export interface KeyPress { ctrl: boolean; alt: boolean; shift: boolean; meta: boolean; code: string }

/** The main key of a press as the shortcut library writes it ("f", "7", "f5"), or null if it cannot be used. */
function mainKey(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-2])$/.test(code)) return code.toLowerCase();
  return null;
}

// Combinations Windows, browsers, Office and Indian/European keyboards already use.
const TAKEN = new Set([
  "ctrl+alt+delete", "ctrl+alt+tab",
  // Ctrl+Alt is AltGr on many keyboards: these type characters (€, @, ₹ and others)
  "ctrl+alt+e", "ctrl+alt+q", "ctrl+alt+4", "ctrl+alt+2", "ctrl+alt+3", "ctrl+alt+7", "ctrl+alt+8", "ctrl+alt+9", "ctrl+alt+0",
  // Windows itself
  "ctrl+alt+d", "alt+shift+f4", "alt+shift+tab",
]);

export type Checked = { ok: true; shortcut: string } | { ok: false; why: string; partial?: string };

/**
 * Check a key press. Rules: no Windows key; at least two of Ctrl, Alt and Shift, and Alt must be one of them
 * (Ctrl+Shift combinations are used by browsers and Office everywhere); a letter, digit or F1-F12; not a known taken one.
 */
export function checkShortcut(k: KeyPress): Checked {
  const mods = [k.ctrl && "ctrl", k.alt && "alt", k.shift && "shift"].filter(Boolean) as string[];
  const key = mainKey(k.code);
  if (k.meta) return { ok: false, why: "The Windows key is kept for Windows. Use Ctrl, Alt or Shift." };
  if (!key) return { ok: false, why: "Hold Ctrl + Alt (or Alt + Shift), then press a letter, number or F1 to F12.", partial: mods.join("+") };
  const s = [...mods, key].join("+");
  if (mods.length < 2 || !k.alt) return { ok: false, why: "Use at least two of Ctrl, Alt and Shift, including Alt. Shorter combinations are already used by other programs." };
  if (TAKEN.has(s)) return { ok: false, why: `${pretty(s)} is already used by Windows or for typing characters. Pick another.` };
  return { ok: true, shortcut: s };
}

/** "ctrl+alt+f" -> ["Ctrl", "Alt", "F"] for showing as key caps. */
export const keyCaps = (s: string) => s.split("+").filter(Boolean).map((p) => (p.length === 1 ? p.toUpperCase() : p[0]!.toUpperCase() + p.slice(1)));
export const pretty = (s: string) => keyCaps(s).join(" + ");

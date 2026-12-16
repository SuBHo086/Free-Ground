// "Pick up where you left off": the NAMES of recent jobs, kept on this device. Never the files, only what was
// called and which tool was used. The person can turn it off or clear it in Settings.

export interface Recent { tool: string; label: string; first: string; at: number }
const KEY = "freeground.recent";
const OFF = "freeground.recent.off";
const MAX = 6;

const read = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const recentEnabled = () => { try { return localStorage.getItem(OFF) !== "1"; } catch { return true; } };

export function loadRecent(): Recent[] {
  if (!recentEnabled()) return [];
  try {
    const v = JSON.parse(read() ?? "[]");
    return Array.isArray(v) ? v.filter((r): r is Recent => typeof r?.tool === "string" && typeof r?.label === "string" && typeof r?.first === "string" && typeof r?.at === "number").slice(0, MAX) : [];
  } catch { return []; }
}

/** Remember a finished job (the tool and the file names). Does nothing when the person turned it off. */
export function addRecent(tool: string, names: string[], now = Date.now()) {
  if (!recentEnabled() || !names.length) return;
  const label = names.length === 1 ? names[0]! : `${names[0]!} and ${names.length - 1} more`;
  const rest = loadRecent().filter((r) => !(r.tool === tool && r.label === label));
  try { localStorage.setItem(KEY, JSON.stringify([{ tool, label, first: names[0]!, at: now }, ...rest].slice(0, MAX))); } catch { /* not remembered */ }
}

export function clearRecent() { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } }
export function setRecentEnabled(on: boolean) {
  try { if (on) localStorage.removeItem(OFF); else { localStorage.setItem(OFF, "1"); localStorage.removeItem(KEY); } } catch { /* not remembered */ }
}

/** "Today", "Yesterday", "3 days ago", then the date. */
export function ago(at: number, now = Date.now()): string {
  const day = (t: number) => Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000);
  const d = day(now) - day(at);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 7) return `${d} days ago`;
  return new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

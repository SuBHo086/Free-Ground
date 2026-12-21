import { useSyncExternalStore } from "react";

// One small message bar at the bottom of the screen ("2 files moved to Trash   Undo"). It lives above every page, so it
// stays when you move to another screen, and it goes away by itself.
type Kind = "plain" | "ok" | "error";
interface Toast { id: number; text: string; kind: Kind; action?: { label: string; run: () => void } }
let current: Toast | null = null;
let n = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function showToast(text: string, action?: Toast["action"], ms = action ? 10_000 : 6_000, kind: Kind = "plain") {
  current = { id: ++n, text, action, kind };
  clearTimeout(timer);
  timer = setTimeout(hide, ms);
  emit();
}
/** A job worked: big green bar with a tick. */
export const showOk = (text: string) => showToast(text, undefined, 9_000, "ok");
/** A job failed: big red bar. */
export const showError = (text: string) => showToast(text, undefined, 12_000, "error");
export function hide() { current = null; clearTimeout(timer); emit(); }

export function ToastHost() {
  const t = useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, () => current);
  if (!t) return null;
  return (
    <div key={t.id} className={`toast${t.kind === "plain" ? "" : ` toast-${t.kind}`}`} role={t.kind === "error" ? "alert" : "status"} aria-live={t.kind === "error" ? "assertive" : "polite"}>
      {t.kind !== "plain" && <span className="toast-ic" aria-hidden="true">{t.kind === "ok" ? "✓" : "!"}</span>}
      <span className="toast-text">{t.text}</span>
      {t.action && <button className="toast-act" onClick={() => { const run = t.action!.run; hide(); run(); }}>{t.action.label}</button>}
      <button className="toast-x" aria-label="Dismiss" onClick={hide}>✕</button>
    </div>
  );
}

import { useSyncExternalStore } from "react";

// One small message bar at the bottom of the screen ("2 files moved to Trash   Undo"). It lives above every page, so it
// stays when you move to another screen, and it goes away by itself.
interface Toast { id: number; text: string; action?: { label: string; run: () => void } }
let current: Toast | null = null;
let n = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function showToast(text: string, action?: Toast["action"], ms = action ? 10_000 : 6_000) {
  current = { id: ++n, text, action };
  clearTimeout(timer);
  timer = setTimeout(hide, ms);
  emit();
}
export function hide() { current = null; clearTimeout(timer); emit(); }

export function ToastHost() {
  const t = useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, () => current);
  if (!t) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      <span className="toast-text">{t.text}</span>
      {t.action && <button className="toast-act" onClick={() => { const run = t.action!.run; hide(); run(); }}>{t.action.label}</button>}
      <button className="toast-x" aria-label="Dismiss" onClick={hide}>✕</button>
    </div>
  );
}

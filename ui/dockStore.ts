import { useSyncExternalStore } from "react";

// On a tool page the bottom bar folds away and one action button takes its place. This remembers that the person
// pulled the bar back (the ▲ button), until they go to another page.
let forced = false;
const subs = new Set<() => void>();
export const setBarForced = (v: boolean) => { if (forced !== v) { forced = v; subs.forEach((f) => f()); } };
export const useBarForced = () => useSyncExternalStore((f) => { subs.add(f); return () => void subs.delete(f); }, () => forced);

/** The text of the action button: the job, and how many files when there are several. */
export const dockLabel = (toolName: string, multiple: boolean, n: number) => (multiple && n > 1 ? `${toolName} · ${n} files` : toolName);

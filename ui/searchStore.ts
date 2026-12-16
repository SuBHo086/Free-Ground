import { useSyncExternalStore } from "react";

// The tool search words, shared by the header search box and the Home screen (so searching from any page lands on Home's results).
let q = "";
let tick = 0; // bumps when someone asks Home to put the cursor in its search box
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const sub = (f: () => void) => { subs.add(f); return () => void subs.delete(f); };

export const setSearch = (v: string) => { q = v; emit(); };
export const useSearch = () => useSyncExternalStore(sub, () => q);
export const requestSearchFocus = () => { tick++; emit(); };
export const useSearchFocusTick = () => useSyncExternalStore(sub, () => tick);

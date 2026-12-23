import { useEffect, useState } from "react";
import { keptFiles } from "./nav";

// Files handed from one screen to the next (home drop box or reader -> a tool). Memory only.
let pending: File[] = [];
export const giveFiles = (files: File[]) => void (pending = files);

/**
 * Receive handed-over files. They are only READ while the screen is built (React may build it twice),
 * and cleared once it is actually on screen, so nothing is lost and nothing lingers.
 * With nothing handed over (you came Back), the files this page had open are used again.
 */
export function useHandedFiles<T>(pick: (files: File[]) => T): T {
  const [value] = useState(() => pick(pending.length ? pending : keptFiles()));
  useEffect(() => { pending = []; }, []);
  return value;
}

/** Settings chosen in the quick menu, handed over with the files: options to pre-fill, start at once, or open the editor. */
export interface Preset { opts?: Record<string, string>; auto?: boolean; edit?: boolean }
let preset: Preset = {};
export const givePreset = (p: Preset) => void (preset = p);
export function usePreset(): Preset {
  const [value] = useState(() => preset);
  useEffect(() => { preset = {}; }, []);
  return value;
}

/** Take the handed-over files now (and forget them): for a screen that is already open when files arrive. */
export function takePending(): File[] {
  const f = pending;
  pending = [];
  return f;
}

import { useEffect, useState } from "react";
import { fontFile, fontInfo, type FontStyle } from "../../../core/font-list";

// Lets the screen show text in the same bundled fonts the saved PDF uses. Each style is handed to the browser once,
// from the bytes built into the app (no network), and only when something needs it.

const BUILT_IN: Record<string, string> = {
  helvetica: 'Helvetica, Arial, "Liberation Sans", sans-serif',
  times: '"Times New Roman", Times, "Liberation Serif", serif',
  courier: '"Courier New", Courier, "Liberation Mono", monospace',
};
const DESC: Record<FontStyle, FontFaceDescriptors> = { r: { weight: "400" }, b: { weight: "700" }, i: { weight: "400", style: "italic" }, bi: { weight: "700", style: "italic" } };
const loaded = new Map<string, Promise<void>>();

/** The CSS font-family for a font id. Bundled fonts fall back to a plain one while their file loads. */
export const cssFamily = (id: string) => BUILT_IN[id] ?? `"FG ${id}", ${fontInfo(id)?.group === "Serif" ? "serif" : fontInfo(id)?.group === "Typewriter" ? "monospace" : "sans-serif"}`;

/** Make the browser know one style of a bundled font. Safe to call many times. */
export function loadFace(id: string, style: FontStyle): Promise<void> {
  const info = fontInfo(id);
  if (!info || info.builtIn || !info.styles.includes(style)) return Promise.resolve();
  const key = `${id}/${style}`;
  let p = loaded.get(key);
  if (!p) {
    p = fontFile(id, style).then(async (bytes) => {
      const face = new FontFace(`FG ${id}`, bytes as Uint8Array<ArrayBuffer>, DESC[style]);
      await face.load();
      document.fonts.add(face);
    }).catch(() => { loaded.delete(key); }); // a font that fails to load just shows in the fallback
    loaded.set(key, p);
  }
  return p;
}

/** Load these faces; returns a number that changes when they arrive, so text can be measured again. */
export function useFaces(list: [string, FontStyle][]): number {
  const [tick, setTick] = useState(0);
  const key = list.map(([id, s]) => `${id}/${s}`).sort().join(",");
  useEffect(() => {
    let live = true;
    void Promise.all(list.map(([id, s]) => loadFace(id, s))).then(() => live && setTick((t) => t + 1));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return tick;
}

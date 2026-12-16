import { syncBrowserBar } from "./theme";

// Accent colour: the user's pick, stored on this device only. Purple is the colour of the app icon; the others come from
// the 12 design concepts (Filebench design PDF); its day and night shades live in styles.css under [data-accent="..."].
// Concepts 06 (lime) and 12 (yellow) are left out: white text on them is not readable.

export interface Accent {
  id: string;
  name: string;
  hex: string; // day shade, for the swatch
}

export const ACCENTS: Accent[] = [
  { id: "terracotta", name: "Terracotta", hex: "#b8401f" }, // the default since the File Shelf design (concept 07)
  { id: "purple", name: "Purple", hex: "#65419c" }, // the app icon's own colour; the default before the File Shelf design
  { id: "indigo", name: "Indigo", hex: "#3d53db" }, // concept 01
  { id: "teal", name: "Teal", hex: "#006e60" }, // concept 03
  { id: "blue", name: "Blue", hex: "#235cb7" }, // concept 04
  { id: "brown", name: "Brown", hex: "#68472e" }, // concept 05
  { id: "violet", name: "Violet", hex: "#7052d2" }, // concept 07
  { id: "berry", name: "Berry", hex: "#ab285e" }, // concept 08
  { id: "olive", name: "Olive", hex: "#685812" }, // concept 09
  { id: "amber", name: "Amber", hex: "#914e12" }, // concept 11
];

const KEY = "freeground.accent";
export const DEFAULT_ACCENT = "terracotta";

export function storedAccent(): string {
  try {
    const v = localStorage.getItem(KEY);
    if (v && ACCENTS.some((a) => a.id === v)) return v;
  } catch {
    /* storage blocked: default colour */
  }
  return DEFAULT_ACCENT;
}

export function applyAccent(id: string) {
  document.documentElement.dataset.accent = id; // every colour, purple included, is an explicit choice
  syncBrowserBar();
}

export function setAccent(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* not remembered, still applied */
  }
  applyAccent(id);
}

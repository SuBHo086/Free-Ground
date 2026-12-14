// The fonts a person can pick for text boxes in the PDF editor.
// Three are the PDF's own built-in fonts (no file needed). The rest are free fonts (SIL Open Font License, Roboto Slab:
// Apache 2.0) from Google Fonts via Fontsource, stored in core/fonts/ as WOFF files with their licences in
// public/licenses/fonts/ (shipped with the app, as the licences ask). Only Western letters are included. Each file is its own lazy chunk: it is loaded only when used.

export type FontStyle = "r" | "b" | "i" | "bi"; // regular, bold, italic, bold italic
export type FontGroup = "Basic" | "Sans" | "Serif" | "Typewriter" | "Handwriting" | "Display";
export interface FontInfo { id: string; name: string; group: FontGroup; styles: FontStyle[]; builtIn?: boolean }

const ALL: FontStyle[] = ["r", "b", "i", "bi"];
export const FONTS: FontInfo[] = [
  { id: "helvetica", name: "Helvetica", group: "Basic", styles: ALL, builtIn: true },
  { id: "times", name: "Times", group: "Basic", styles: ALL, builtIn: true },
  { id: "courier", name: "Courier", group: "Basic", styles: ALL, builtIn: true },
  { id: "inter", name: "Inter", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "roboto", name: "Roboto", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "open-sans", name: "Open Sans", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "lato", name: "Lato", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "montserrat", name: "Montserrat", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "poppins", name: "Poppins", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "nunito", name: "Nunito", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "source-sans-3", name: "Source Sans 3", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "noto-sans", name: "Noto Sans", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "work-sans", name: "Work Sans", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "raleway", name: "Raleway", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "fira-sans", name: "Fira Sans", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "pt-sans", name: "PT Sans", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "mulish", name: "Mulish", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "rubik", name: "Rubik", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "karla", name: "Karla", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "barlow", name: "Barlow", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "dm-sans", name: "DM Sans", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "manrope", name: "Manrope", group: "Sans", styles: ["r", "b"] },
  { id: "ibm-plex-sans", name: "IBM Plex Sans", group: "Sans", styles: ["r", "b", "i", "bi"] },
  { id: "oswald", name: "Oswald", group: "Sans", styles: ["r", "b"] },
  { id: "merriweather", name: "Merriweather", group: "Serif", styles: ["r", "b", "i", "bi"] },
  { id: "lora", name: "Lora", group: "Serif", styles: ["r", "b", "i", "bi"] },
  { id: "playfair-display", name: "Playfair Display", group: "Serif", styles: ["r", "b", "i", "bi"] },
  { id: "eb-garamond", name: "EB Garamond", group: "Serif", styles: ["r", "b", "i", "bi"] },
  { id: "libre-baskerville", name: "Libre Baskerville", group: "Serif", styles: ["r", "b", "i", "bi"] },
  { id: "crimson-text", name: "Crimson Text", group: "Serif", styles: ["r", "b", "i", "bi"] },
  { id: "pt-serif", name: "PT Serif", group: "Serif", styles: ["r", "b", "i", "bi"] },
  { id: "noto-serif", name: "Noto Serif", group: "Serif", styles: ["r", "b", "i", "bi"] },
  { id: "source-serif-4", name: "Source Serif 4", group: "Serif", styles: ["r", "b", "i", "bi"] },
  { id: "roboto-slab", name: "Roboto Slab", group: "Serif", styles: ["r", "b"] },
  { id: "bitter", name: "Bitter", group: "Serif", styles: ["r", "b", "i", "bi"] },
  { id: "cormorant-garamond", name: "Cormorant Garamond", group: "Serif", styles: ["r", "b", "i", "bi"] },
  { id: "spectral", name: "Spectral", group: "Serif", styles: ["r", "b", "i", "bi"] },
  { id: "roboto-mono", name: "Roboto Mono", group: "Typewriter", styles: ["r", "b", "i", "bi"] },
  { id: "source-code-pro", name: "Source Code Pro", group: "Typewriter", styles: ["r", "b", "i", "bi"] },
  { id: "jetbrains-mono", name: "Jetbrains Mono", group: "Typewriter", styles: ["r", "b", "i", "bi"] },
  { id: "courier-prime", name: "Courier Prime", group: "Typewriter", styles: ["r", "b", "i", "bi"] },
  { id: "space-mono", name: "Space Mono", group: "Typewriter", styles: ["r", "b", "i", "bi"] },
  { id: "dancing-script", name: "Dancing Script", group: "Handwriting", styles: ["r", "b"] },
  { id: "caveat", name: "Caveat", group: "Handwriting", styles: ["r", "b"] },
  { id: "pacifico", name: "Pacifico", group: "Handwriting", styles: ["r"] },
  { id: "great-vibes", name: "Great Vibes", group: "Handwriting", styles: ["r"] },
  { id: "kalam", name: "Kalam", group: "Handwriting", styles: ["r", "b"] },
  { id: "indie-flower", name: "Indie Flower", group: "Handwriting", styles: ["r"] },
  { id: "patrick-hand", name: "Patrick Hand", group: "Handwriting", styles: ["r"] },
  { id: "sacramento", name: "Sacramento", group: "Handwriting", styles: ["r"] },
  { id: "bebas-neue", name: "Bebas Neue", group: "Display", styles: ["r"] },
  { id: "lobster", name: "Lobster", group: "Display", styles: ["r"] },
  { id: "abril-fatface", name: "Abril Fatface", group: "Display", styles: ["r"] },
  { id: "anton", name: "Anton", group: "Display", styles: ["r"] },
];
export const FONT_GROUPS: FontGroup[] = ["Basic", "Sans", "Serif", "Typewriter", "Handwriting", "Display"];
export const fontInfo = (id: string) => FONTS.find((f) => f.id === id);

/** The style to use: the one asked for if the font has it, else the nearest one it has (bold before italic). */
export function styleFor(info: FontInfo, bold: boolean, italic: boolean): FontStyle {
  const want: FontStyle = bold && italic ? "bi" : bold ? "b" : italic ? "i" : "r";
  if (info.styles.includes(want)) return want;
  if (want === "bi") return info.styles.includes("b") ? "b" : info.styles.includes("i") ? "i" : "r";
  return "r";
}

const FILE: Record<FontStyle, string> = { r: "400-normal", b: "700-normal", i: "400-italic", bi: "700-italic" };
const files = import.meta.glob<string>("./fonts/*.woff", { query: "?inline", import: "default" });

/** The WOFF file of a font style, as bytes (built into the app; no network). */
export async function fontFile(id: string, style: FontStyle): Promise<Uint8Array> {
  const load = files[`./fonts/${id}-${FILE[style]}.woff`];
  if (!load) throw new Error(`The font "${id}" is not in this app.`);
  const url = await load(); // "data:font/woff;base64,..."
  const bin = atob(url.slice(url.indexOf(",") + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Output naming is the USER's choice. We never add our own name unless the user keeps the default suffix.

export type NamingMode = "suffix" | "replace" | "custom";

export interface NamingPrefs {
  mode: NamingMode;
  suffix: string; // may be empty: the user can remove it
  custom: string;
}

export const defaultNaming: NamingPrefs = { mode: "suffix", suffix: "_FreeGround", custom: "" };

const splitExt = (name: string): [string, string] => {
  const i = name.lastIndexOf(".");
  return i > 0 ? [name.slice(0, i), name.slice(i)] : [name, ""];
};

// Only characters that are illegal in Windows/Android file names. Unicode (Hindi, Bengali...) is kept.
const clean = (stem: string) => stem.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim() || "file";

export function outputName(
  inputName: string,
  producedName: string,
  prefs: NamingPrefs,
  index = 0,
  total = 1,
): string {
  const [inStem] = splitExt(inputName);
  const [, ext] = splitExt(producedName);
  let stem: string;
  if (prefs.mode === "replace") stem = inStem;
  else if (prefs.mode === "custom" && prefs.custom.trim()) {
    stem = prefs.custom.trim();
    // typed "my copy.pdf": don't produce "my copy.pdf.pdf"
    if (ext && stem.length > ext.length && stem.toLowerCase().endsWith(ext.toLowerCase())) stem = stem.slice(0, -ext.length);
  }
  else stem = inStem + prefs.suffix;
  if (total > 1) stem += `_${index + 1}`;
  return clean(stem) + ext;
}

import { FONTS } from "./font-list";

// Pick the closest of our fonts for a font named inside a PDF ("ABCDEF+OpenSans-Bold", "TimesNewRomanPSMT", ...).
// First an exact family match (many PDFs use the same free fonts we ship), then the style the PDF says it has.

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export function matchFont(pdfName: string, hints: { serif?: boolean; mono?: boolean } = {}): string {
  const name = squash(pdfName.replace(/^[A-Z]{6}\+/, "").replace(/[-,](bold|italic|oblique|regular|medium|semibold|light|black|mt|psmt).*$/i, ""));
  // Longest names first, so "Roboto Mono" wins over "Roboto" and "Noto Serif" over "Noto Sans".
  for (const f of [...FONTS].sort((a, b) => b.name.length - a.name.length)) {
    if (f.builtIn) continue;
    const n = squash(f.name);
    if (name.startsWith(n) || name.includes(n)) return f.id;
  }
  if (/courier|mono|consol|typewriter/.test(name) || hints.mono) return "courier";
  if (/times|georgia|garamond|book|serif|roman|cambria|minion/.test(name) && !/sans/.test(name)) return "times";
  if (hints.serif && !/sans|arial|helvet|calibri|verdana|segoe/.test(name)) return "times";
  return "helvetica";
}

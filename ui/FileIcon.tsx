import { kindByName } from "./viewer/kinds";

// One icon per file type: the same folded-page shape, its own colour, symbol and small label. Drawn in code (no
// image files), so it works offline, stays sharp at any size and adds almost nothing to the download.

type Sym = "lines" | "grid" | "slide" | "md" | "braces" | "tag" | "book" | "zip" | "pic" | "note" | "play" | "q";
interface Def { label: string; color: string; sym: Sym }

const DEFS: Record<string, Def> = {
  pdf: { label: "PDF", color: "#E24B4A", sym: "lines" },
  docx: { label: "DOCX", color: "#378ADD", sym: "lines" },
  xlsx: { label: "XLSX", color: "#3B6D11", sym: "grid" },
  csv: { label: "CSV", color: "#1D9E75", sym: "grid" },
  pptx: { label: "PPTX", color: "#D85A30", sym: "slide" },
  text: { label: "TXT", color: "#888780", sym: "lines" },
  markdown: { label: "MD", color: "#5F5E5A", sym: "md" },
  json: { label: "JSON", color: "#BA7517", sym: "braces" },
  xml: { label: "XML", color: "#993C1D", sym: "tag" },
  html: { label: "HTML", color: "#D4537E", sym: "tag" },
  code: { label: "CODE", color: "#534AB7", sym: "tag" },
  epub: { label: "EPUB", color: "#7F77DD", sym: "book" },
  zip: { label: "ZIP", color: "#854F0B", sym: "zip" },
  jpg: { label: "JPG", color: "#0F6E56", sym: "pic" },
  png: { label: "PNG", color: "#185FA5", sym: "pic" },
  svg: { label: "SVG", color: "#993556", sym: "pic" },
  image: { label: "IMG", color: "#0F6E56", sym: "pic" },
  audio: { label: "AUDIO", color: "#3C3489", sym: "note" },
  video: { label: "VIDEO", color: "#A32D2D", sym: "play" },
  unknown: { label: "FILE", color: "#888780", sym: "q" },
};

/** Which icon a file gets: by its name (pictures are told apart by their ending). */
export function iconIdOf(name: string): string {
  const kind = kindByName(name);
  if (kind !== "image") return kind;
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  return ext === "jpg" || ext === "jpeg" ? "jpg" : ext === "png" ? "png" : ext === "svg" ? "svg" : "image";
}
export const ICON_IDS = Object.keys(DEFS);

const symbol = (s: Sym, c: string) => {
  switch (s) {
    case "lines": return <path d="M14 22h20M14 27h20M14 32h14" stroke={c} strokeWidth="2" />;
    case "grid": return <><rect x="13" y="19" width="22" height="16" fill="none" stroke={c} strokeWidth="1.8" /><path d="M13 24.5h22M13 29.5h22M20.5 19v16M27.5 19v16" stroke={c} strokeWidth="1.4" /></>;
    case "slide": return <><rect x="12" y="19" width="24" height="15" rx="1.5" fill="none" stroke={c} strokeWidth="1.8" /><path d="M17 30v-4M22 30v-7M27 30v-5M31 30v-8" stroke={c} strokeWidth="2" /></>;
    case "md": return <text x="24" y="31" textAnchor="middle" fontSize="11" fontWeight="700" fill={c} fontFamily="sans-serif">M↓</text>;
    case "braces": return <text x="24" y="32" textAnchor="middle" fontSize="14" fontWeight="700" fill={c} fontFamily="monospace">{"{ }"}</text>;
    case "tag": return <path d="M19 21l-6 6 6 6M29 21l6 6-6 6M26 19l-4 16" stroke={c} strokeWidth="2" fill="none" />;
    case "book": return <path d="M14 20h8a2 2 0 012 2v13a2 2 0 00-2-2h-8zM34 20h-8a2 2 0 00-2 2v13a2 2 0 012-2h8z" fill="none" stroke={c} strokeWidth="1.8" />;
    case "zip": return <><path d="M24 14v4M24 20v2M24 24v2" stroke={c} strokeWidth="3" /><rect x="21" y="27" width="6" height="7" rx="1" fill="none" stroke={c} strokeWidth="1.8" /></>;
    case "pic": return <><rect x="13" y="19" width="22" height="16" rx="1.5" fill="none" stroke={c} strokeWidth="1.8" /><circle cx="19" cy="24" r="2" fill={c} /><path d="M14 34l7-6 5 4 3-3 6 5" fill="none" stroke={c} strokeWidth="1.8" /></>;
    case "note": return <><path d="M21 32V21l10-2v11" fill="none" stroke={c} strokeWidth="1.8" /><circle cx="19" cy="32" r="2.5" fill={c} /><circle cx="29" cy="30" r="2.5" fill={c} /></>;
    case "play": return <><circle cx="24" cy="27" r="8" fill="none" stroke={c} strokeWidth="1.8" /><path d="M22 23v8l6-4z" fill={c} /></>;
    case "q": return <text x="24" y="32" textAnchor="middle" fontSize="14" fontWeight="700" fill={c} fontFamily="sans-serif">?</text>;
  }
};

/** The icon for a file, from its name (or an icon id). `size` is the width in px. */
export function FileIcon({ name, id, size = 28 }: { name?: string; id?: string; size?: number }) {
  const d = DEFS[id ?? iconIdOf(name ?? "")] ?? DEFS.unknown!;
  const w = Math.max(22, d.label.length * 7 + 8);
  const fs = d.label.length > 4 ? 6.5 : d.label.length > 3 ? 7.5 : 8.5;
  return (
    <svg className="fileicon" width={size} height={size * 1.18} viewBox="0 0 48 57" aria-hidden="true" focusable="false">
      <path d="M8 2h22l12 12v39a2 2 0 01-2 2H8a2 2 0 01-2-2V4a2 2 0 012-2z" fill="#fff" stroke={d.color} strokeWidth="2" />
      <path d="M30 2v10a2 2 0 002 2h10" fill={d.color} fillOpacity=".25" stroke={d.color} strokeWidth="2" />
      {symbol(d.sym, d.color)}
      <rect x="6" y="40" width={w} height="11" rx="2" fill={d.color} />
      <text x={6 + w / 2} y="48.3" textAnchor="middle" fontSize={fs} fontWeight="700" fill="#fff" fontFamily="sans-serif">{d.label}</text>
    </svg>
  );
}

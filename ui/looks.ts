import type { ToolMeta } from "../core/types";

// UI-only details kept out of the core registry. Symbols are plain Unicode (no icon font to download).
const ICONS: Record<string, string> = {
  "merge-pdf": "⊞",
  "compress-pdf": "↘",
  "split-pdf": "◫",
  "extract-pages": "⇱",
  "delete-pages": "⊟",
  "rotate-pdf": "↻",
  "reverse-pdf": "⇅",
  "images-to-pdf": "▣",
  "convert-image": "⇄",
  "remove-exif": "⊘",
  "pdf-to-images": "▧",
  "pdf-to-text": "≡",
  "compress-image": "⇲",
  "edit-image": "⛶",
  "strip-metadata": "◌",
  "page-numbers": "#",
  "watermark-pdf": "◈",
  "add-blank-pages": "□",
  "pages-per-sheet": "▦",
  "page-size": "⤢",
};
export const toolIcon = (t: ToolMeta) => ICONS[t.id] ?? "▤";

const IMAGE_EXT = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".gif", ".svg"];

/** Filter chips come from what each tool accepts, so a new tool lands in the right chip by itself. */
export function categoryOf(t: ToolMeta): string {
  if (t.accept.includes(".pdf")) return "PDF";
  if (t.accept.some((e) => IMAGE_EXT.includes(e))) return "Images";
  return "Other";
}

export const extOf = (name: string) => {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i).toLowerCase();
};

/** Tools that accept every one of these files. */
export const toolsFor = (files: File[], list: ToolMeta[]) =>
  list.filter((t) => files.every((f) => t.accept.includes(extOf(f.name))));

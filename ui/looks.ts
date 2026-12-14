import type { ToolMeta } from "../core/types";

// UI-only details kept out of the core registry.
const ICONS: Record<string, string> = {
  "merge-pdf": "merge",
  "compress-pdf": "compress",
  "split-pdf": "split",
  "extract-pages": "extract",
  "delete-pages": "remove",
  "rotate-pdf": "rotate",
  "reverse-pdf": "reverse",
  "images-to-pdf": "image",
  "convert-image": "convert",
  "remove-exif": "hidden",
  "pdf-to-images": "images",
  "pdf-to-text": "text",
  "compress-image": "shrink",
  "edit-image": "crop",
  "strip-metadata": "eraser",
  "page-numbers": "hash",
  "watermark-pdf": "drop",
  "add-blank-pages": "addpage",
  "pages-per-sheet": "grid",
  "page-size": "resize"
};
/** Name of the tool's line icon in ui/icons.tsx. */
export const toolIcon = (t: ToolMeta) => ICONS[t.id] ?? "file";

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

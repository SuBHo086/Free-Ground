import { tools } from "../core/registry";
import type { ToolMeta } from "../core/types";
import { VIEW_EXTS } from "./viewer/kinds";

// The home shelf: files are grouped by what kind of file they are, and each group shows the tools that work on it.

export interface Format {
  id: string;
  name: string;
  art: string; // the short label drawn on the card
  tone: 1 | 2 | 3 | 4 | 5 | 6; // colour (see --p1..--p6 in styles.css)
  blurb: string;
  exts: string[];
}

export const FORMATS: Format[] = [
  { id: "pdf", name: "PDFs", art: "PDF", tone: 1, blurb: "Read, compress, organise", exts: [".pdf"] },
  { id: "office", name: "Office files", art: "DOC", tone: 2, blurb: "Word, sheets, slides", exts: [".docx", ".xlsx", ".pptx"] },
  { id: "images", name: "Images", art: "IMG", tone: 3, blurb: "Resize, convert, combine", exts: [".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".avif", ".svg", ".heic"] },
  { id: "text", name: "Text & data", art: "TXT", tone: 5, blurb: "Text, JSON, tables", exts: [".txt", ".md", ".csv", ".json", ".xml", ".html"] },
  { id: "ebook", name: "E-books", art: "EPUB", tone: 6, blurb: "Open and read", exts: [".epub"] },
  { id: "zip", name: "Archives", art: "ZIP", tone: 4, blurb: "Look inside", exts: [".zip"] },
];
export const formatById = (id: string) => FORMATS.find((f) => f.id === id);

// The reader is not a file-to-file tool, so it is not in the registry; it is offered on every format that it can open.
export const READER: ToolMeta = {
  id: "reader", name: "Open & read files", description: "Open PDF, text, tables, JSON, pictures, ZIP and more. Then use any tool on the file.",
  status: "stable", keywords: ["open", "read", "view", "viewer", "reader", "preview", "pdf", "json", "csv", "text", "markdown", "zip", "html", "txt", "code"], platforms: ["web"],
  accept: VIEW_EXTS, minFiles: 1, multiple: false,
};

/** The reader as shown on one format's page. E-books are still beta (see BETA_KINDS in viewer/kinds.ts). */
export const readerFor = (f: Format): ToolMeta => (f.id === "ebook" ? { ...READER, status: "beta" } : READER);

/** The tools that accept at least one of the format's file types (hidden tools never show). */
export const toolsForFormat = (f: Format) => tools.filter((t) => !t.hidden && t.accept.some((e) => f.exts.includes(e)));
/** Can the reader open this kind of file? */
export const readerOpens = (f: Format) => f.exts.some((e) => READER.accept.includes(e));

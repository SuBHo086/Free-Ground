// What kind of file is this? Decided from the file's first bytes AND its name (the name alone can lie).

export type Kind =
  | "pdf" | "image" | "audio" | "video" | "markdown" | "csv" | "json" | "xml" | "html"
  | "code" | "text" | "zip" | "docx" | "xlsx" | "epub" | "pptx" | "unknown";

const BY_EXT: Record<string, Kind> = {};
const add = (kind: Kind, exts: string) => exts.split(" ").forEach((e) => (BY_EXT["." + e] = kind));
add("pdf", "pdf");
add("image", "jpg jpeg png webp gif bmp avif svg ico");
add("audio", "mp3 wav ogg oga m4a aac flac opus");
add("video", "mp4 webm ogv m4v mov");
add("markdown", "md markdown");
add("csv", "csv tsv");
add("json", "json geojson");
add("xml", "xml");
add("html", "html htm");
add("zip", "zip");
add("docx", "docx");
add("xlsx", "xlsx");
add("epub", "epub");
add("pptx", "pptx");
add("text", "txt text log");
add("code", "js mjs ts tsx jsx py java c h cpp hpp cs go rs rb php sh bat ps1 css scss sql yaml yml toml ini cfg conf swift kt lua r dart vue svelte tex");

// Real document formats we do not open yet. Said plainly instead of showing a confusing ZIP list or raw codes.
const NOT_YET = new Set([".ppt", ".doc", ".xls", ".ods", ".odt", ".odp", ".rtf"]);

/** Every extension the viewer understands: for the drop boxes. */
export const VIEW_EXTS = Object.keys(BY_EXT);

const PACKED: Kind[] = ["docx", "xlsx", "epub", "pptx", "zip"]; // formats that are ZIP files inside

const starts = (d: Uint8Array, ...b: number[]) => b.every((v, i) => d[i] === v);

/** True when the start of the file looks like readable text (no zero bytes, which text never has). */
export function looksLikeText(head: Uint8Array): boolean {
  if (starts(head, 0xff, 0xfe) || starts(head, 0xfe, 0xff)) return true; // UTF-16 text has zero bytes but starts with a mark
  const n = Math.min(head.length, 8192);
  for (let i = 0; i < n; i++) if (head[i] === 0) return false;
  return true;
}

export function kindOf(name: string, head: Uint8Array): Kind {
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".")).toLowerCase() : "";
  const byName = BY_EXT[ext];
  if (NOT_YET.has(ext) && !starts(head, 0x25, 0x50, 0x44, 0x46)) return "unknown";
  if (starts(head, 0x25, 0x50, 0x44, 0x46)) return "pdf"; // %PDF
  if (starts(head, 0x89, 0x50, 0x4e, 0x47) || starts(head, 0xff, 0xd8, 0xff) || starts(head, 0x47, 0x49, 0x46, 0x38)) return "image";
  if (starts(head, 0x52, 0x49, 0x46, 0x46) && head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50) return "image"; // WebP
  if (starts(head, 0x50, 0x4b, 0x03, 0x04)) return byName === "docx" || byName === "xlsx" || byName === "epub" || byName === "pptx" ? byName : "zip"; // ZIP family
  if (byName === "pdf") return looksLikeText(head) && head.length > 0 ? "text" : "unknown"; // says .pdf but is not one: show it as text if it reads as text
  if (byName && !PACKED.includes(byName)) {
    // Text-like types must really be text; media and images are trusted by name (they have no simple header test).
    const textual = ["markdown", "csv", "json", "xml", "html", "code", "text"].includes(byName);
    return textual && !looksLikeText(head) ? "unknown" : byName;
  }
  if (byName) return "unknown"; // .docx/.xlsx/.epub/.pptx/.zip that is not a ZIP inside
  return looksLikeText(head) && head.length > 0 ? "text" : "unknown";
}

export const KIND_LABEL: Record<Kind, string> = {
  pdf: "PDF", image: "Picture", audio: "Audio", video: "Video", markdown: "Markdown", csv: "Table (CSV)", json: "JSON", xml: "XML",
  html: "Web page", code: "Code", text: "Text", zip: "ZIP archive", docx: "Word document", xlsx: "Excel sheet", epub: "E-book (EPUB)", pptx: "PowerPoint", unknown: "Unknown",
};

/** Kinds the reader shows only roughly (no slide design), or that were tried on too few real files to be called stable. */
export const BETA_KINDS: Kind[] = ["pptx", "epub"];

/** Kinds we can change and save in the viewer (plain text underneath). */
export const EDITABLE: Kind[] = ["text", "markdown", "json", "csv", "code"];

/** The kind from the file's name alone (for lists, where the bytes are not read). */
export const kindByName = (name: string): Kind => BY_EXT[name.includes(".") ? name.slice(name.lastIndexOf(".")).toLowerCase() : ""] ?? "unknown";

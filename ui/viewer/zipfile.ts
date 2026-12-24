import { unzipSync } from "fflate";
import { decodeText } from "./text";

// Small helpers for formats that are ZIP files of XML (EPUB, PowerPoint).

const dec = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

/** Where does `rel` point, when written inside the file `base`? ("ppt/slides/s1.xml" + "../media/a.png" = "ppt/media/a.png") */
export function resolvePath(base: string, rel: string): string {
  const parts = rel.startsWith("/") ? [] : base.split("/").slice(0, -1);
  for (const p of rel.split("#")[0]!.split("?")[0]!.split("/")) {
    const s = dec(p);
    if (s === "..") parts.pop();
    else if (s && s !== ".") parts.push(s);
  }
  return parts.join("/");
}

const MAX_PART = 50_000_000; // one part bigger than this is ignored (guards against zip bombs)
const MAX_TOTAL = 300_000_000; // a document that unpacks to more than this is refused: it would use up a phone's memory

/** Unpack just one file from a ZIP. */
export function entry(data: Uint8Array, name: string): Uint8Array | null {
  try {
    return unzipSync(data, { filter: (f) => f.name === name && f.originalSize <= MAX_PART })[name] ?? null;
  } catch {
    return null;
  }
}

/** Unpack every file whose name passes `want`. Throws, before unpacking anything, when they are too big together. */
export function entries(data: Uint8Array, want: (name: string) => boolean): Record<string, Uint8Array> {
  let total = 0;
  unzipSync(data, { filter: (f) => { if (want(f.name)) total += f.originalSize; return false; } }); // sizes only
  if (total > MAX_TOTAL) throw new Error("too big");
  return unzipSync(data, { filter: (f) => want(f.name) && f.originalSize <= MAX_PART });
}

export const parseXml = (b: Uint8Array): Document => new DOMParser().parseFromString(decodeText(b), "application/xml");

/** Elements by local name, ignoring XML prefixes (a:t, p:sp ...). */
export const all = (n: Document | Element, name: string): Element[] => Array.from(n.getElementsByTagNameNS("*", name));

/** Direct child elements, optionally only one name. */
export const kids = (n: Element, name?: string): Element[] =>
  Array.from(n.childNodes).filter((c): c is Element => c.nodeType === 1 && (!name || (c as Element).localName === name));

export const IMAGE_MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", svg: "image/svg+xml" };
export const mimeOf = (path: string): string | null => IMAGE_MIME[path.split(".").pop()!.toLowerCase()] ?? null;

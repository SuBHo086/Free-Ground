import { all, entry, parseXml, resolvePath } from "./zipfile";
import { decodeText } from "./text";

// EPUB = a ZIP with META-INF/container.xml -> the package file (.opf) -> the list of chapters in reading order.

export interface Chapter {
  path: string; // where the chapter is inside the ZIP
  label: string; // from the table of contents, or "Part 3"
}
export interface Epub {
  title: string;
  author: string;
  chapters: Chapter[];
  read: (path: string) => Uint8Array | null;
}

export function openEpub(data: Uint8Array): Epub {
  const container = entry(data, "META-INF/container.xml");
  const root = container && all(parseXml(container), "rootfile")[0]?.getAttribute("full-path");
  const opfBytes = root ? entry(data, root) : null;
  if (!root || !opfBytes) throw new Error("not an EPUB");
  const opf = parseXml(opfBytes);

  const items = new Map(all(opf, "item").map((i) => [i.getAttribute("id") ?? "", { href: i.getAttribute("href") ?? "", type: i.getAttribute("media-type") ?? "", props: i.getAttribute("properties") ?? "" }]));
  const spine = all(opf, "itemref").map((r) => items.get(r.getAttribute("idref") ?? "")).filter((i): i is NonNullable<typeof i> => !!i && /html/.test(i.type));

  // Names from the table of contents: the older NCX file, or the newer "nav" page.
  const labels = new Map<string, string>();
  const note = (tocPath: string, src: string | null, text: string | undefined | null) => {
    const label = text?.replace(/\s+/g, " ").trim();
    if (!src || !label) return;
    const p = resolvePath(tocPath, src);
    if (!labels.has(p)) labels.set(p, label);
  };
  for (const it of items.values()) {
    const tocPath = resolvePath(root, it.href);
    try {
      if (it.type === "application/x-dtbncx+xml") {
        const b = entry(data, tocPath);
        if (b) for (const np of all(parseXml(b), "navPoint")) note(tocPath, all(np, "content")[0]?.getAttribute("src") ?? null, all(np, "text")[0]?.textContent);
      } else if (/\bnav\b/.test(it.props)) {
        const b = entry(data, tocPath);
        const nav = b && all(parseXml(b), "nav")[0];
        if (nav) for (const a of all(nav, "a")) note(tocPath, a.getAttribute("href"), a.textContent);
      }
    } catch { /* a damaged table of contents: chapters are just numbered */ }
  }

  const title = all(opf, "title")[0]?.textContent?.trim() ?? "";
  const author = all(opf, "creator")[0]?.textContent?.trim() ?? "";
  const chapters = spine.map((it, i) => {
    const path = resolvePath(root, it.href);
    return { path, label: labels.get(path) ?? `Part ${i + 1}` };
  });
  return { title, author, chapters, read: (p) => entry(data, p) };
}

/** One chapter as an inert document tree (never put on the page as HTML). */
export function parseChapter(bytes: Uint8Array): Element {
  const text = decodeText(bytes);
  let doc = new DOMParser().parseFromString(text, "application/xhtml+xml");
  if (all(doc, "parsererror").length) doc = new DOMParser().parseFromString(text, "text/html"); // sloppy book: read it leniently
  return all(doc, "body")[0] ?? doc.documentElement;
}

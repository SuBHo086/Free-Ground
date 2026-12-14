import { useEffect, useMemo, useState } from "react";
import { openEpub, parseChapter } from "./epub";
import { openPptx } from "./pptx";
import { SafeBody } from "./safehtml";
import { mimeOf, resolvePath } from "./zipfile";

// Readers for e-books (EPUB) and slide decks (PowerPoint). Both are approximate: the words and pictures, not the design.

const blobUrl = (bytes: Uint8Array, mime: string) => URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }));

export function EpubView({ data }: { data: Uint8Array }) {
  const book = useMemo(() => { try { return openEpub(data); } catch { return null; } }, [data]);
  const [i, setI] = useState(0);
  const chapter = book?.chapters[i];
  const [page, setPage] = useState<{ root: Element; urls: Map<string, string> } | null>(null);

  useEffect(() => {
    if (!book || !chapter) return;
    const bytes = book.read(chapter.path);
    if (!bytes) { setPage(null); return; }
    const root = parseChapter(bytes);
    const urls = new Map<string, string>();
    // Pictures live inside the book: unpack the ones this chapter uses and show them from a temporary local address.
    for (const img of Array.from(root.getElementsByTagNameNS("*", "img"))) {
      const src = img.getAttribute("src");
      if (!src || /^[a-z][a-z0-9+.-]*:/i.test(src)) continue; // anything with an address like http: is never loaded
      const p = resolvePath(chapter.path, src);
      const mime = mimeOf(p);
      const b = mime && !urls.has(p) ? book.read(p) : null;
      if (b && mime) urls.set(p, blobUrl(b, mime));
    }
    setPage({ root, urls });
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [book, chapter]);

  if (!book) return <p className="error" role="alert">This EPUB could not be read. It may be damaged or protected.</p>;
  if (!book.chapters.length) return <p className="empty">This book has no readable chapters.</p>;
  const go = (n: number) => { setI(n); window.scrollTo(0, 0); };
  const nav = (
    <div className="epub-nav">
      <button className="btn" disabled={i === 0} onClick={() => go(i - 1)}>← Previous</button>
      <select aria-label="Chapter" value={i} onChange={(e) => go(Number(e.target.value))}>
        {book.chapters.map((c, j) => <option key={j} value={j}>{c.label}</option>)}
      </select>
      <button className="btn" disabled={i === book.chapters.length - 1} onClick={() => go(i + 1)}>Next →</button>
    </div>
  );
  return (
    <>
      <p className="muted">{book.title}{book.author ? `, ${book.author}` : ""}. Chapter {i + 1} of {book.chapters.length}.</p>
      <p className="notice" role="note">Approximate view: the words and pictures are shown, but not the book's own fonts, colours or page design.</p>
      {nav}
      {page ? <SafeBody root={page.root} img={(src) => page.urls.get(resolvePath(chapter!.path, src)) ?? null} /> : <p className="error" role="alert">This chapter could not be read.</p>}
      {nav}
    </>
  );
}

function ZipImage({ read, path, alt }: { read: (p: string) => Uint8Array | null; path: string; alt: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const mime = mimeOf(path);
    const b = mime ? read(path) : null;
    if (!b || !mime) { setUrl(""); return; }
    const u = blobUrl(b, mime);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [read, path]);
  return url ? <img className="docx-img" src={url} alt={alt} /> : <p className="muted">[picture not shown: {path.split("/").pop()}]</p>;
}

const PAGE = 20;

export function PptxView({ data }: { data: Uint8Array }) {
  const deck = useMemo(() => { try { return openPptx(data); } catch { return null; } }, [data]);
  const [shown, setShown] = useState(PAGE);
  if (!deck) return <p className="error" role="alert">This presentation could not be read. It may be damaged or protected.</p>;
  if (!deck.slides.length) return <p className="empty">This presentation has no slides.</p>;
  return (
    <>
      <p className="muted">{deck.slides.length} slides.</p>
      <p className="notice" role="note">Approximate view: the words, tables and pictures of each slide are shown in reading order, not the slide design, colours or animations.</p>
      {deck.slides.slice(0, shown).map((s, n) => (
        <section className="slide" key={n} aria-label={`Slide ${n + 1}`}>
          <div className="slide-n">Slide {n + 1}</div>
          {s.title && <h2>{s.title}</h2>}
          {s.blocks.map((b, j) =>
            b.t === "p" ? <p key={j} className="slide-p" style={{ marginLeft: `${b.level * 1.4}em` }}>{b.text}</p>
            : b.t === "img" ? <ZipImage key={j} read={deck.read} path={b.path} alt={b.alt} />
            : <div key={j} className="fv-table"><table><tbody>{b.rows.map((r, x) => <tr key={x}>{r.map((c, y) => (x === 0 ? <th key={y}>{c}</th> : <td key={y}>{c}</td>))}</tr>)}</tbody></table></div>,
          )}
          {s.notes && <details><summary>Speaker notes</summary><p className="slide-p">{s.notes}</p></details>}
        </section>
      ))}
      {deck.slides.length > shown && <button className="btn" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, deck.slides.length - shown)} more slides</button>}
    </>
  );
}

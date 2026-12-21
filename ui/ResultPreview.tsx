import { useEffect, useRef, useState } from "react";
import type { FileOutput } from "../core/types";
import { formatSize } from "./format";
import { FileIcon } from "./FileIcon";
import { openPdf, renderDensity, type PDFDocumentProxy } from "./viewer/pdf";

// A look at what a tool made, before you save: first page of a PDF (with ‹ › to step through), the picture itself,
// or an icon for files that cannot be drawn. Before and after side by side when one file went in and one came out.
// Everything stays in memory on this device. Only the page on screen is drawn, so weak phones are not slowed down.

interface Item { name: string; mime: string; size: number; load: () => Promise<Uint8Array> }
const isPdf = (m: Item) => m.mime === "application/pdf";
const isImg = (m: Item) => m.mime.startsWith("image/");
const MAX_TILES = 6;

const fromOutput = (o: FileOutput): Item => ({ name: o.name, mime: o.mime, size: o.data.length, load: async () => o.data.slice() }); // a copy: pdf.js takes ownership of the bytes it is given
const fromInput = (f: File): Item => ({
  name: f.name,
  mime: f.type || (/\.pdf$/i.test(f.name) ? "application/pdf" : ""),
  size: f.size,
  load: async () => new Uint8Array(await f.arrayBuffer()),
});

/** A PDF opened for as long as the tile is on screen. */
function usePdf(item: Item, on: boolean) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!on) return;
    let dead = false;
    let d: PDFDocumentProxy | null = null;
    (async () => {
      try {
        d = await openPdf(await item.load());
        if (dead) void d.loadingTask.destroy(); else setDoc(d);
      } catch { if (!dead) setFailed(true); }
    })();
    return () => { dead = true; setDoc(null); void d?.loadingTask.destroy(); };
  }, [item, on]);
  return { doc, failed };
}

function PdfPage({ doc, page, width }: { doc: PDFDocumentProxy; page: number; width: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ratio, setRatio] = useState(1.3);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let stop = false;
    let task: { cancel(): void; promise: Promise<unknown> } | undefined;
    (async () => {
      try {
        const p = await doc.getPage(Math.min(Math.max(1, page), doc.numPages));
        if (stop) return;
        const base = p.getViewport({ scale: 1 });
        setRatio(base.height / base.width);
        const vp = p.getViewport({ scale: width / base.width });
        const d = renderDensity();
        c.width = Math.floor(vp.width * d);
        c.height = Math.floor(vp.height * d);
        task = p.render({ canvas: c, viewport: vp, transform: d === 1 ? undefined : [d, 0, 0, d, 0, 0] });
        await task.promise;
      } catch { /* cancelled or unreadable: the box stays empty */ }
    })();
    return () => { stop = true; task?.cancel(); };
  }, [doc, page, width]);
  return <canvas ref={canvas} style={{ width, height: Math.round(width * ratio), background: "#fff", display: "block" }} />;
}

/** One thing to look at. `page` is shared when two tiles are compared, so they turn together. */
function Tile({ item, big, page, maxW, onPages }: { item: Item; big: boolean; page: number; maxW: number; onPages?: (n: number) => void }) {
  const [near, setNear] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const pdf = usePdf(item, near && isPdf(item));
  useEffect(() => { if (pdf.doc) onPages?.(pdf.doc.numPages); }, [pdf.doc, onPages]);
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!near || !isImg(item)) return;
    let dead = false;
    let u = "";
    void item.load().then((d) => { if (!dead) setUrl((u = URL.createObjectURL(new Blob([d.slice()], { type: item.mime })))); });
    return () => { dead = true; if (u) URL.revokeObjectURL(u); setUrl(""); };
  }, [item, near]);
  const w = big ? Math.max(130, Math.min(520, maxW - 8)) : 130; // enlarged, but never wider than the screen
  return (
    <div ref={box} className="rp-view" style={{ maxWidth: "100%" }}>
      {isPdf(item) && pdf.doc && <PdfPage doc={pdf.doc} page={page} width={w} />}
      {isImg(item) && url && <img src={url} alt={item.name} style={{ maxWidth: w, maxHeight: big ? 520 : 170, display: "block", objectFit: "contain" }} />}
      {((isPdf(item) && !pdf.doc) || (isImg(item) && !url)) && <div className="rp-wait" style={{ width: w, height: Math.round(w * 1.2) }}>{pdf.failed ? <FileIcon name={item.name} size={44} /> : "…"}</div>}
      {!isPdf(item) && !isImg(item) && <div className="rp-wait" style={{ width: w, height: 120 }}><FileIcon name={item.name} size={52} /></div>}
    </div>
  );
}

export function ResultPreview({ outs, ins }: { outs: FileOutput[]; ins: File[] }) {
  const [big, setBig] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(520); // the room this preview has, so an enlarged picture fits a phone screen
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const on = () => setAvail(el.clientWidth);
    on();
    const ro = new ResizeObserver(on);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const after = outs.map(fromOutput);
  const before = ins.map(fromInput);
  const compare = after.length === 1 && before.length === 1 && (isPdf(after[0]!) && isPdf(before[0]!) || isImg(after[0]!) && isImg(before[0]!));
  const single = after.length === 1 && isPdf(after[0]!);
  const shown = after.slice(0, MAX_TILES);

  const pager = single && pages > 1 && (
    <div className="rp-pager">
      <button className="icon" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button>
      <span className="muted">Page {page} of {pages}</span>
      <button className="icon" aria-label="Next page" disabled={page >= pages} onClick={() => setPage(page + 1)}>›</button>
    </div>
  );

  return (
    <div className="rp" ref={root} aria-label="Preview of the result">
      {compare ? (
        <div className="rp-compare">
          <figure><button className="rp-tap" onClick={() => setBig(!big)} aria-label="Show larger or smaller"><Tile item={before[0]!} big={big} page={page} maxW={avail} /></button><figcaption className="muted">Before · {formatSize(before[0]!.size)}</figcaption></figure>
          <figure><button className="rp-tap rp-after" onClick={() => setBig(!big)} aria-label="Show larger or smaller"><Tile item={after[0]!} big={big} page={page} maxW={avail} onPages={setPages} /></button><figcaption className="rp-ok">After · {formatSize(after[0]!.size)}</figcaption></figure>
        </div>
      ) : (
        <div className="rp-grid">
          {shown.map((o, i) => (
            <figure key={`${o.name}-${i}`}>
              <button className="rp-tap" onClick={() => setBig(!big)} aria-label={`Show ${o.name} larger or smaller`}><Tile item={o} big={big && shown.length === 1} page={page} maxW={avail} onPages={single ? setPages : undefined} /></button>
              <figcaption className="muted">{o.name} · {formatSize(o.size)}</figcaption>
            </figure>
          ))}
        </div>
      )}
      {after.length > MAX_TILES && <p className="muted">+ {after.length - MAX_TILES} more files, not shown here. They are all saved.</p>}
      {pager}
      <p className="muted rp-hint">Tap a picture to see it larger.</p>
    </div>
  );
}

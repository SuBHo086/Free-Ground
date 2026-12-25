import { memo, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { PageViewport, PDFPageProxy } from "pdfjs-dist";
import type { PDFDocumentProxy } from "./pdf";
import type { Rect } from "./search";

export interface PageGeo { scale: number; ptW: number; ptH: number }
interface Props {
  doc: PDFDocumentProxy;
  pageNo: number; // 1-based
  width: number; // CSS pixels the page should be drawn at
  aspect: number; // height / width, a guess until the page itself is loaded
  density: number;
  root: Element | null; // scroll container, for "is it near the screen?"
  label: string;
  hits?: { rect: Rect; active: boolean }[]; // search matches to highlight, in PDF page units
  /** Something drawn over the page (the editor). Gets the page number, its size in PDF points and the screen pixels per point. */
  overlay?: (page: number, g: PageGeo) => ReactNode;
}

// Over this many pixels a single canvas gets too heavy for phones. The page is then drawn a bit softer, and only the part
// on the screen is drawn sharp on top of it.
const MAX_PIXELS = 5_000_000;

const quiet = (e: unknown) => { if (!(e instanceof Error && e.name === "RenderingCancelledException")) throw e; };
const free = (c: HTMLCanvasElement | null) => { if (c) { c.width = 0; c.height = 0; c.remove(); } }; // give the pixels back at once

/**
 * One page. It only draws while it is on or near the screen, and throws the drawing away when it scrolls far off.
 * That keeps memory flat on a 500-page PDF and on weak phones. On a zoom the old picture stays, stretched, until the
 * new one is ready, so the page never goes blank.
 */
export const PageCanvas = memo(function PageCanvas({ doc, pageNo, width, aspect, density, root, label, hits, overlay }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const shown = useRef<HTMLCanvasElement | null>(null);
  const [near, setNear] = useState(false);
  const [ratio, setRatio] = useState(aspect);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<PageViewport | null>(null); // lets us turn PDF positions into screen positions

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNear(!!e?.isIntersecting), { root, rootMargin: "100% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    if (near) return () => { /* keep the picture until the next one is ready */ };
    free(shown.current);
    shown.current = null;
  }, [near]);
  useEffect(() => () => { free(shown.current); shown.current = null; }, [doc, pageNo]);

  useEffect(() => {
    if (!near) return;
    let task: { cancel: () => void } | null = null, sharp: HTMLCanvasElement | null = null, sharpTask: { cancel: () => void } | null = null;
    let timer = 0, stop = false, unlisten = () => {};
    const draw = (page: PDFPageProxy, c: HTMLCanvasElement, scale: number, d: number, x = 0, y = 0) =>
      page.render({ canvas: c, viewport: page.getViewport({ scale }), transform: d === 1 && !x && !y ? undefined : [d, 0, 0, d, -x * d, -y * d] });

    // The sharp part: what is on the screen now, redrawn when the scrolling rests.
    const drawSharp = async (page: PDFPageProxy, scale: number, w: number, h: number) => {
      const b = box.current?.getBoundingClientRect(), r = root?.getBoundingClientRect();
      if (stop || !b || !r) return;
      const x = Math.max(0, Math.floor(r.left - b.left)), y = Math.max(0, Math.floor(r.top - b.top));
      const cw = Math.min(w, Math.ceil(r.right - b.left)) - x, ch = Math.min(h, Math.ceil(r.bottom - b.top)) - y;
      sharpTask?.cancel();
      if (cw < 1 || ch < 1) return;
      const c = document.createElement("canvas");
      c.className = "pv-sharp";
      c.width = Math.floor(cw * density); c.height = Math.floor(ch * density);
      Object.assign(c.style, { left: x + "px", top: y + "px", width: cw + "px", height: ch + "px" });
      try {
        const t = draw(page, c, scale, density, x, y);
        sharpTask = t;
        await t.promise;
        if (stop) return free(c);
        holder.current?.append(c);
        free(sharp);
        sharp = c;
      } catch (e) { free(c); quiet(e); }
    };

    const start = async () => {
      const c = document.createElement("canvas");
      try {
        const page = await doc.getPage(pageNo);
        if (stop) return;
        const base = page.getViewport({ scale: 1 });
        setRatio(base.height / base.width);
        const scale = width / base.width, h = base.height * scale;
        setView(page.getViewport({ scale }));
        const over = width * h * density * density > MAX_PIXELS;
        const d = over ? Math.min(density, Math.sqrt(MAX_PIXELS / (width * h))) : density;
        c.width = Math.floor(width * d);
        c.height = Math.floor(h * d);
        if (!shown.current) { holder.current?.append(c); shown.current = c; } // nothing there yet: let it appear as it is drawn
        const t = draw(page, c, scale, d);
        task = t;
        await t.promise;
        if (stop) { if (shown.current !== c) free(c); return; }
        if (shown.current !== c) { holder.current?.prepend(c); free(shown.current); shown.current = c; }
        setFailed(false);
        if (over && root) {
          const later = () => { clearTimeout(timer); timer = window.setTimeout(() => void drawSharp(page, scale, width, h).catch(() => { /* the softer picture stays */ }), 120); };
          root.addEventListener("scroll", later, { passive: true });
          unlisten = () => root.removeEventListener("scroll", later);
          later();
        }
      } catch (e) {
        if (shown.current !== c) free(c);
        try { quiet(e); } catch { if (!stop) setFailed(true); }
      }
    };
    // Several zoom steps in a row draw once, at the end.
    timer = window.setTimeout(() => void start(), shown.current ? 90 : 0);
    return () => {
      stop = true;
      clearTimeout(timer);
      unlisten();
      task?.cancel();
      sharpTask?.cancel();
      free(sharp);
    };
  }, [near, doc, pageNo, width, density, root]);

  const scale = view ? width / (view.width / view.scale) : 0; // follows the zoom at once, before the page is drawn again
  return (
    <div ref={box} className="pv-page" style={{ width, height: Math.round(width * ratio) }} data-page={pageNo} aria-label={label} role="img">
      <div ref={holder} className="pv-canvas" />
      {view && !failed && hits?.map((h, i) => {
        const k = width / view.width;
        const [x1, y1] = view.convertToViewportPoint(h.rect[0], h.rect[1]).map((v) => v * k) as [number, number];
        const [x2, y2] = view.convertToViewportPoint(h.rect[2], h.rect[3]).map((v) => v * k) as [number, number];
        return <span key={i} className={`pv-hit${h.active ? " active" : ""}`} style={{ left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) }} aria-hidden="true" />;
      })}
      {view && !failed && overlay?.(pageNo, { scale, ptW: view.width / view.scale, ptH: view.height / view.scale })}
      {failed && <span className="pv-fail">This page could not be drawn.</span>}
    </div>
  );
});

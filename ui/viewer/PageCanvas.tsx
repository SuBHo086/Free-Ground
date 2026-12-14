import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { PageViewport } from "pdfjs-dist";
import type { PDFDocumentProxy } from "./pdf";
import type { Rect } from "./search";

interface Props {
  doc: PDFDocumentProxy;
  pageNo: number; // 1-based
  width: number; // CSS pixels the page should be drawn at
  aspect: number; // height / width, a guess until the page itself is loaded
  density: number;
  root: Element | null; // scroll container, for "is it near the screen?"
  label: string;
  hits?: { rect: Rect; active: boolean }[]; // search matches to highlight, in PDF page units
  /** Something drawn over the page (the editor). Gets the page size in PDF points and the screen pixels per point. */
  overlay?: (g: { scale: number; ptW: number; ptH: number }) => ReactNode;
}

// Over this many pixels a single canvas gets too heavy for phones; the page is drawn a bit softer instead.
const MAX_PIXELS = 8_000_000;

/**
 * One page. It only draws while it is on or near the screen, and throws the drawing away when it scrolls far off.
 * That keeps memory flat on a 500-page PDF and on weak phones.
 */
export function PageCanvas({ doc, pageNo, width, aspect, density, root, label, hits, overlay }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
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
    const c = canvas.current;
    if (!near || !c) {
      if (c) { c.width = 0; c.height = 0; } // free the pixels
      return;
    }
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    let stop = false;
    (async () => {
      try {
        const page = await doc.getPage(pageNo);
        if (stop) return;
        const base = page.getViewport({ scale: 1 });
        setRatio(base.height / base.width);
        const scale = width / base.width;
        let d = density;
        const vp = page.getViewport({ scale });
        setView(vp);
        if (vp.width * vp.height * d * d > MAX_PIXELS) d = Math.sqrt(MAX_PIXELS / (vp.width * vp.height));
        c.width = Math.floor(vp.width * d);
        c.height = Math.floor(vp.height * d);
        task = page.render({ canvas: c, viewport: vp, transform: d === 1 ? undefined : [d, 0, 0, d, 0, 0] });
        await task.promise;
        setFailed(false);
      } catch (e) {
        if (!stop && !(e instanceof Error && e.name === "RenderingCancelledException")) setFailed(true);
      }
    })();
    return () => {
      stop = true;
      task?.cancel();
    };
  }, [near, doc, pageNo, width, density]);

  return (
    <div ref={box} className="pv-page" style={{ width, height: Math.round(width * ratio) }} data-page={pageNo} aria-label={label} role="img">
      <canvas ref={canvas} />
      {view && !failed && hits?.map((h, i) => {
        const [x1, y1] = view.convertToViewportPoint(h.rect[0], h.rect[1]) as [number, number];
        const [x2, y2] = view.convertToViewportPoint(h.rect[2], h.rect[3]) as [number, number];
        return <span key={i} className={`pv-hit${h.active ? " active" : ""}`} style={{ left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) }} aria-hidden="true" />;
      })}
      {view && !failed && overlay && (() => {
        const ptW = view.width / view.scale; // the page's own size in points, as seen (turned pages included)
        return overlay({ scale: width / ptW, ptW, ptH: view.height / view.scale });
      })()}
      {failed && <span className="pv-fail">This page could not be drawn.</span>}
    </div>
  );
}

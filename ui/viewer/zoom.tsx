import { useEffect, useRef } from "react";
import { Icon } from "../icons";

// Zoom for document views: the same -, %, + and "Fit" everywhere, plus two-finger pinch on touch screens.
// The document keeps its real size and layout; zoom only scales it, so nothing is squeezed to fit the screen.

export const MIN_ZOOM = 0.25, MAX_ZOOM = 4;
export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));

export interface PinchMid { x: number; y: number }

/**
 * Two-finger pinch on an element. `move` gets the size change since the fingers went down (1 = unchanged) and the
 * point between the fingers; `end` gets the final change. One-finger scrolling is left to the browser.
 */
export function usePinch(el: HTMLElement | null, on: { move?: (ratio: number, mid: PinchMid) => void; end: (ratio: number, mid: PinchMid) => void }) {
  const cb = useRef(on);
  cb.current = on;
  useEffect(() => {
    if (!el) return;
    let start = 0, ratio = 1, mid: PinchMid = { x: 0, y: 0 };
    const dist = (t: TouchList) => Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
    const midOf = (t: TouchList) => ({ x: (t[0]!.clientX + t[1]!.clientX) / 2, y: (t[0]!.clientY + t[1]!.clientY) / 2 });
    const down = (e: TouchEvent) => { if (e.touches.length === 2) { start = dist(e.touches); ratio = 1; mid = midOf(e.touches); } };
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !start) return;
      e.preventDefault(); // our zoom, not the whole page's
      ratio = dist(e.touches) / start;
      mid = midOf(e.touches);
      cb.current.move?.(ratio, mid);
    };
    const up = (e: TouchEvent) => { if (start && e.touches.length < 2) { cb.current.end(ratio, mid); start = 0; } };
    el.addEventListener("touchstart", down, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", up);
    el.addEventListener("touchcancel", up);
    return () => {
      el.removeEventListener("touchstart", down);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", up);
      el.removeEventListener("touchcancel", up);
    };
  }, [el]);
}

/** -, the zoom level, + and Fit. Each + or - is one step of 25% of the current size. */
export function ZoomBar({ zoom, setZoom, fit, fitLabel = "Fit width" }: { zoom: number; setZoom: (z: number) => void; fit: number; fitLabel?: string }) {
  return (
    <span className="zoombar" role="group" aria-label="Zoom">
      <button className="icon" aria-label="Zoom out" title="Zoom out" disabled={zoom <= MIN_ZOOM} onClick={() => setZoom(clampZoom(zoom / 1.25))}><Icon name="minus" size={18} /></button>
      <button className="btn ghost zoom-pct" title="Actual size (100%)" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
      <button className="icon" aria-label="Zoom in" title="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => setZoom(clampZoom(zoom * 1.25))}><Icon name="plus" size={18} /></button>
      <button className="btn ghost" onClick={() => setZoom(clampZoom(fit))}>{fitLabel}</button>
    </span>
  );
}

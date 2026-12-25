import { useCallback, useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { Icon } from "../icons";

// Zoom for document views: the same -, %, + and "Fit" everywhere, plus two-finger pinch on touch screens.
// The document keeps its real size and layout; zoom only scales it, so nothing is squeezed to fit the screen.

export const MIN_ZOOM = 0.25, MAX_ZOOM = 4;
export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));

export interface PinchMid { x: number; y: number }

/** Double-tap steps up through these, triple-tap steps down. Multiples of the starting size (1 = 100%). Change them here. */
export const TAP_STEPS = [1, 1.25, 1.5, 2];

interface GestureOpts {
  scroller: HTMLElement | null; // the box that scrolls sideways (and up/down, unless windowY)
  content: () => HTMLElement[]; // what gets scaled on screen while the fingers move
  zoom: number;
  setZoom: (z: number) => void;
  home: number; // the "100%" for double/triple tap
  min?: number;
  max?: number;
  windowY?: boolean; // up/down scrolling belongs to the whole page, not the box
}

/**
 * Zoom gestures for a document view: two-finger pinch, Ctrl + mouse wheel (or a touchpad pinch), double-tap to step in,
 * triple-tap to step out. Returns a function that zooms and keeps a spot (the middle, if none is given) in place.
 * While the fingers move, the content is only scaled on screen (no re-layout, so the scroll position is not disturbed).
 * When they lift, the real zoom is set and the spot that was under the fingers is put back under them.
 */
export function useGestureZoom(o: GestureOpts) {
  const opts = useRef(o);
  opts.current = o;
  const zoomRef = useRef<((next: number, p: PinchMid) => void) | null>(null);
  const el = o.scroller;
  useEffect(() => {
    if (!el) return;
    const cur = () => opts.current;
    const lo = () => cur().min ?? MIN_ZOOM, hi = () => cur().max ?? MAX_ZOOM;

    // Set the zoom, and keep the point at screen spot "at" (inside content item idx, as a fraction of it) under that spot.
    const setAnd = (next: number, a: { idx: number; fx: number; fy: number } | null, at: PinchMid) => {
      if (Math.abs(next - cur().zoom) > 0.005) flushSync(() => cur().setZoom(next)); // the new size and place show in the same frame
      if (!a) return;
      const fix = () => {
        const item = cur().content()[a.idx];
        if (!item || live.length) return;
        const r = item.getBoundingClientRect();
        el.scrollLeft += r.left + a.fx * r.width - at.x;
        const dy = r.top + a.fy * r.height - at.y;
        if (cur().windowY) window.scrollBy(0, dy); else el.scrollTop += dy;
      };
      fix();
      if (cur().windowY) requestAnimationFrame(() => requestAnimationFrame(fix)); // Word pages settle their height a moment later
    };
    const anchorAt = (p: PinchMid) => {
      const items = cur().content();
      let best = 0, bestD = Infinity;
      items.forEach((it, i) => {
        const r = it.getBoundingClientRect();
        const d = Math.max(r.top - p.y, 0, p.y - r.bottom);
        if (d < bestD) { bestD = d; best = i; }
      });
      const r = items[best]?.getBoundingClientRect();
      return r ? { idx: best, fx: (p.x - r.left) / (r.width || 1), fy: (p.y - r.top) / (r.height || 1) } : null;
    };
    const zoomTo = (next: number, p: PinchMid) => {
      setAnd(next, anchorAt(p), p);
    };
    zoomRef.current = zoomTo;

    // ---- pinch: grab, stretch (screen only), let go (the real zoom)
    let d0 = 0, z0 = 1, m0: PinchMid = { x: 0, y: 0 }, mid = m0, ratio = 1, live: { el: HTMLElement; ox: number; oy: number; k: number }[] = [];
    const dist = (t: TouchList) => Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
    const midOf = (t: TouchList) => ({ x: (t[0]!.clientX + t[1]!.clientX) / 2, y: (t[0]!.clientY + t[1]!.clientY) / 2 });
    const grab = (p: PinchMid) => {
      z0 = cur().zoom; m0 = mid = p; ratio = 1;
      const vh = window.innerHeight;
      live = cur().content().flatMap((it) => {
        const r = it.getBoundingClientRect();
        // k: how much an already-zoomed parent shrinks it; transforms work in its own (unshrunk) pixels
        const k = r.width / (it.offsetWidth || r.width) || 1;
        return r.bottom < -vh || r.top > 2 * vh ? [] : [{ el: it, ox: (m0.x - r.left) / k, oy: (m0.y - r.top) / k, k }];
      });
    };
    const stretch = (to: number, p: PinchMid) => {
      ratio = Math.min(hi() / z0, Math.max(lo() / z0, to));
      mid = p;
      const tx = mid.x - m0.x, ty = mid.y - m0.y;
      for (const l of live) {
        l.el.style.transformOrigin = `${l.ox}px ${l.oy}px`;
        l.el.style.transform = `translate(${tx / l.k}px, ${ty / l.k}px) scale(${ratio})`;
      }
    };
    const letGo = () => {
      const a = anchorAt(mid); // where the finger spot is in the scaled picture, before we drop the scaling
      for (const l of live) { l.el.style.transform = ""; l.el.style.transformOrigin = ""; }
      live = [];
      setAnd(clampZoom(z0 * ratio), a, mid);
    };
    // ---- Ctrl + wheel: many small steps, one real zoom when the wheel rests
    let wheelTimer = 0;
    const endWheel = () => { if (!wheelTimer) return; clearTimeout(wheelTimer); wheelTimer = 0; letGo(); };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return endWheel();
      e.preventDefault(); // our zoom, not the whole page's
      if (d0) return;
      const p = { x: e.clientX, y: e.clientY };
      if (wheelTimer && Math.hypot(p.x - mid.x, p.y - mid.y) > 4) endWheel(); // the mouse moved on: zoom around the new spot
      if (!wheelTimer) grab(p);
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      stretch(ratio * Math.exp(-Math.max(-100, Math.min(100, dy)) * (Math.abs(dy) < 40 ? 0.01 : 0.0022)), mid); // small steps come from a touchpad
      clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(endWheel, 160);
    };
    // ---- taps
    let tapStart: { x: number; y: number; t: number } | null = null, taps = 0, last: PinchMid = { x: 0, y: 0 }, timer = 0;

    const down = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        tapStart = null; taps = 0; clearTimeout(timer);
        d0 = dist(e.touches);
        grab(midOf(e.touches));
      } else if (e.touches.length === 1) {
        const t = e.touches[0]!;
        const tgt = e.target as Element | null;
        tapStart = tgt?.closest("button, a, input, select, textarea, [contenteditable=true], .ed-mark, [data-draw]") ? null : { x: t.clientX, y: t.clientY, t: Date.now() };
      } else tapStart = null;
    };
    const move = (e: TouchEvent) => {
      if (tapStart && e.touches.length === 1) {
        const t = e.touches[0]!;
        if (Math.hypot(t.clientX - tapStart.x, t.clientY - tapStart.y) > 12) tapStart = null;
      }
      if (e.touches.length !== 2 || !d0) return;
      e.preventDefault(); // our zoom, not the whole page's
      stretch(dist(e.touches) / d0, midOf(e.touches));
    };
    const up = (e: TouchEvent) => {
      if (d0 && e.touches.length < 2) {
        d0 = 0;
        letGo();
        return;
      }
      if (!tapStart || e.touches.length) return;
      const t = e.changedTouches[0]!;
      const quick = Date.now() - tapStart.t < 300;
      const near = taps === 0 || Math.hypot(t.clientX - last.x, t.clientY - last.y) < 40;
      tapStart = null;
      if (!quick) { taps = 0; return; }
      taps = near ? taps + 1 : 1;
      last = { x: t.clientX, y: t.clientY };
      clearTimeout(timer);
      if (taps >= 2) e.preventDefault(); // no extra click from the second and third tap
      timer = window.setTimeout(() => {
        const n = taps; taps = 0;
        if (n < 2) return;
        const { zoom, home } = cur();
        const levels = TAP_STEPS.map((s) => clampZoom(s * home));
        const next = n === 2
          ? (levels.find((l) => l > zoom + 0.005) ?? clampZoom(home)) // past the top: back to 100%
          : ([...levels].reverse().find((l) => l < zoom - 0.005) ?? clampZoom(home));
        if (Math.abs(next - zoom) > 0.005) zoomTo(next, last);
      }, 280);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", endWheel, true);
    el.addEventListener("touchstart", down, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", up, { passive: false });
    el.addEventListener("touchcancel", up, { passive: false });
    return () => {
      clearTimeout(timer);
      clearTimeout(wheelTimer);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("pointerdown", endWheel, true);
      el.removeEventListener("touchstart", down);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", up);
      el.removeEventListener("touchcancel", up);
    };
  }, [el]);
  return useCallback((next: number, at?: PinchMid) => {
    const r = opts.current.scroller?.getBoundingClientRect();
    if (r) zoomRef.current?.(next, at ?? { x: r.left + r.width / 2, y: r.top + r.height / 2 });
  }, []);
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

// Shapes and pen strokes: how each one is drawn, shared by the editor (as SVG) and the saved PDF, so both look the same.

export const SHAPES = ["rect", "ellipse", "triangle", "star", "line", "arrow", "tick", "pen"] as const;
export type Shape = (typeof SHAPES)[number];
export interface ShapeStyle { shape: Shape; color: string; line: number; dash: boolean; fill: string; opacity: number }

/** Shapes with an inside that can be filled. */
export const canFill = (s: Shape) => s === "rect" || s === "ellipse" || s === "triangle" || s === "star";
/** Shapes set by their two ends, not by a box. */
export const isLine = (s: Shape) => s === "line" || s === "arrow";
export const dashOf = (line: number) => [line * 3, line * 2.5];

const n = (v: number) => String(Math.round(v * 1000) / 1000);
const p = (x: number, y: number) => `${n(x)} ${n(y)}`;

/** A smooth curve through a hand-drawn stroke: x, y, x, y, ... */
export function penPath(q: number[]): string {
  let d = `M${p(q[0]!, q[1]!)}`;
  if (q.length < 6) return d + `L${p(q[q.length - 2]!, q[q.length - 1]!)}`; // one tap is a dot (round line ends)
  let ax = q[0]!, ay = q[1]!;
  for (let i = 2; i < q.length - 2; i += 2) {
    // Curve to the middle of the next piece, pulled towards this point (a quadratic curve, written as a cubic one for PDF).
    const cx = q[i]!, cy = q[i + 1]!, bx = (cx + q[i + 2]!) / 2, by = (cy + q[i + 3]!) / 2;
    d += `C${p(ax + (cx - ax) * 2 / 3, ay + (cy - ay) * 2 / 3)} ${p(bx + (cx - bx) * 2 / 3, by + (cy - by) * 2 / 3)} ${p(bx, by)}`;
    ax = bx; ay = by;
  }
  return d + `L${p(q[q.length - 2]!, q[q.length - 1]!)}`;
}

/**
 * The shape's lines inside its box: x to the right, y DOWN, from the box's top-left corner, in points.
 * `head` is the arrow's point, kept apart when the line is dashed so the point itself stays solid.
 */
export function shapePath(m: { shape: Shape; w: number; h: number; line: number; dash?: boolean; pts?: number[] }): { d: string; head?: string } {
  const { w, h } = m;
  if (m.shape === "rect") return { d: `M0 0L${p(w, 0)}L${p(w, h)}L${p(0, h)}Z` };
  if (m.shape === "ellipse") {
    const k = 0.5523, rx = w / 2, ry = h / 2; // four curves make a circle
    return { d: `M${p(0, ry)}C${p(0, ry - k * ry)} ${p(rx - k * rx, 0)} ${p(rx, 0)}C${p(rx + k * rx, 0)} ${p(w, ry - k * ry)} ${p(w, ry)}C${p(w, ry + k * ry)} ${p(rx + k * rx, h)} ${p(rx, h)}C${p(rx - k * rx, h)} ${p(0, ry + k * ry)} ${p(0, ry)}Z` };
  }
  if (m.shape === "triangle") return { d: `M${p(w / 2, 0)}L${p(w, h)}L${p(0, h)}Z` };
  if (m.shape === "star") {
    const at = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.4 : 1, a = -Math.PI / 2 + (i * Math.PI) / 5; return p((w / 2) * (1 + r * Math.cos(a)), (h / 2) * (1 + r * Math.sin(a))); });
    return { d: `M${at.join("L")}Z` };
  }
  if (m.shape === "tick") return { d: `M${p(0, h * 0.55)}L${p(w * 0.36, h)}L${p(w, 0)}` };
  const q = (m.pts ?? [0, 0, 1, 1]).map((v, i) => v * (i % 2 ? h : w));
  if (m.shape === "pen") return { d: penPath(q) };
  const [x1, y1, x2, y2] = q as [number, number, number, number];
  const d = `M${p(x1, y1)}L${p(x2, y2)}`;
  if (m.shape === "line") return { d };
  const a = Math.atan2(y2 - y1, x2 - x1), len = Math.min(6 + m.line * 2.5, Math.hypot(x2 - x1, y2 - y1) * 0.6);
  const head = `M${p(x2 - len * Math.cos(a - 0.5), y2 - len * Math.sin(a - 0.5))}L${p(x2, y2)}L${p(x2 - len * Math.cos(a + 0.5), y2 - len * Math.sin(a + 0.5))}`;
  return m.dash ? { d, head } : { d: d + head };
}

/** Points on the page (x, y, x, y, ...) -> the box around them, and the same points as parts of that box (0 to 1). */
export function boxOf(q: number[]): { x: number; y: number; w: number; h: number; pts: number[] } {
  let x = Infinity, y = Infinity, X = -Infinity, Y = -Infinity;
  for (let i = 0; i < q.length; i += 2) { x = Math.min(x, q[i]!); X = Math.max(X, q[i]!); y = Math.min(y, q[i + 1]!); Y = Math.max(Y, q[i + 1]!); }
  const w = X - x, h = Y - y;
  return { x, y, w, h, pts: q.map((v, i) => (i % 2 ? (h ? (v - y) / h : 0) : w ? (v - x) / w : 0)) };
}

/** Drops points of a stroke that are closer than `gap` to the last one kept, so files stay small and dragging stays quick. */
export function thin(q: number[], gap: number): number[] {
  const out = [q[0]!, q[1]!];
  for (let i = 2; i < q.length; i += 2) {
    if (i === q.length - 2 || Math.hypot(q[i]! - out[out.length - 2]!, q[i + 1]! - out[out.length - 1]!) >= gap) out.push(q[i]!, q[i + 1]!);
  }
  return out;
}

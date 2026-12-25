import { memo, type SVGProps } from "react";
import type { ShapeMark } from "../../../core/edit-ops";
import { canFill, dashOf, shapePath, type ShapeStyle } from "../../../core/shapes";

/** How a shape looks on screen, as SVG. Everything is in PDF points; `scale` makes it screen pixels. */
export const strokeOf = (s: ShapeStyle): SVGProps<SVGPathElement> => ({
  stroke: s.color, strokeWidth: s.line, strokeLinecap: "round", strokeLinejoin: "round",
  strokeDasharray: s.dash ? dashOf(s.line).join(" ") : undefined, fill: s.fill && canFill(s.shape) ? s.fill : "none",
});

export const ShapeView = memo(function ShapeView({ m, scale, live }: { m: ShapeMark; scale: number; live: boolean }) {
  const { d, head } = shapePath(m);
  return (
    <svg className="ed-rep" aria-hidden="true">
      <g transform={`scale(${scale})`}>
        <g opacity={m.opacity}>
          <path d={d} {...strokeOf(m)} />
          {head && <path d={head} {...strokeOf(m)} strokeDasharray={undefined} />}
        </g>
        {/* An unseen wider line, so thin shapes are easy to hit with a finger. */}
        {live && <path className="ed-hit" d={d} stroke="transparent" strokeWidth={Math.max(m.line, 18 / scale)} fill={m.fill && canFill(m.shape) ? "transparent" : "none"} />}
      </g>
    </svg>
  );
});

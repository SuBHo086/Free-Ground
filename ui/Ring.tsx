import { useEffect, useMemo, useState, type KeyboardEvent as RKey } from "react";
import { tools } from "../core/registry";
import { baseName, desktop } from "./desktop";
import { Icon } from "./icons";
import { extOf, toolIcon, toolsFor } from "./looks";
import { VIEW_EXTS } from "./viewer/kinds";

// The round quick menu (Windows app). A ring cut into slices, one per tool that fits the selected files.
// Pointing at a slice pops it out; the file name and the pointed tool show in the middle.
const SIZE = 400, C = SIZE / 2, R_OUT = 176, R_IN = 74, GAP = 0.025; // GAP: radians left empty between slices

const pt = (r: number, a: number) => `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
/** One ring slice from angle a0 to a1 (radians, 0 = right, clockwise). */
function slice(a0: number, a1: number) {
  const big = a1 - a0 > Math.PI ? 1 : 0;
  return `M${pt(R_OUT, a0)} A${R_OUT} ${R_OUT} 0 ${big} 1 ${pt(R_OUT, a1)} L${pt(R_IN, a1)} A${R_IN} ${R_IN} 0 ${big} 0 ${pt(R_IN, a0)}Z`;
}

export default function Ring() {
  const [paths, setPaths] = useState<string[]>([]);
  const [hot, setHot] = useState(-1);
  const [opened, setOpened] = useState(0); // bumps on every open, to replay the opening animation

  useEffect(() => {
    if (!desktop) return;
    const d = desktop;
    void d.core.invoke<string[]>("ring_files").then(setPaths);
    const off = d.event.listen<string[]>("ring-files", (e) => { setPaths(e.payload); setHot(-1); setOpened((n) => n + 1); });
    const close = () => void d.core.invoke("ring_close");
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("blur", close);
    window.addEventListener("keydown", key);
    return () => { void off.then((f) => f()); window.removeEventListener("blur", close); window.removeEventListener("keydown", key); };
  }, []);

  const names = paths.map(baseName);
  const items = useMemo(() => {
    const list = toolsFor(names.map((name) => ({ name }) as File), tools).map((t) => ({ id: t.id, label: t.name, icon: toolIcon(t) }));
    if (names.length === 1 && VIEW_EXTS.includes(extOf(names[0]!))) list.unshift({ id: "read", label: "Open & read", icon: "read" });
    return list;
  }, [paths]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => void desktop?.core.invoke("ring_close");
  const pick = (id: string) => void desktop?.core.invoke("ring_pick", { tool: id });
  const onKey = (e: RKey, id: string) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(id); } };
  const n = items.length, step = (2 * Math.PI) / Math.max(n, 1);
  const message = !names.length ? "Select a file in File Explorer, then press Ctrl+Alt+F." : !n ? "No tools for this kind of file yet." : "";

  return (
    <div className="pie" key={opened} onMouseLeave={() => setHot(-1)}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="menu" aria-label="Quick menu">
        <circle className="pie-rim" cx={C} cy={C} r={R_OUT + 5} />
        {items.map((it, i) => {
          const a0 = -Math.PI / 2 - step / 2 + i * step, a1 = a0 + step, mid = (a0 + a1) / 2;
          const g = n > 1 ? GAP : 0, r = (R_OUT + R_IN) / 2;
          const pop = hot === i ? 16 : 0;
          return (
            <g key={it.id} className={"pie-slice" + (hot === i ? " hot" : hot >= 0 ? " dim" : "")} role="menuitem" tabIndex={0} aria-label={it.label}
              style={{ transform: `translate(${pop * Math.cos(mid)}px, ${pop * Math.sin(mid)}px)`, animationDelay: `${i * 18}ms` }}
              onMouseEnter={() => setHot(i)} onFocus={() => setHot(i)} onClick={() => pick(it.id)} onKeyDown={(e) => onKey(e, it.id)}>
              <path d={n === 1 ? `M${C} ${C - R_OUT}a${R_OUT} ${R_OUT} 0 1 1 -0.01 0Z M${C} ${C - R_IN}a${R_IN} ${R_IN} 0 1 0 0.01 0Z` : slice(a0 + g, a1 - g)} />
              <g transform={`translate(${C + r * Math.cos(mid) - 13} ${C + r * Math.sin(mid) - 13})`}><Icon name={it.icon} size={26} /></g>
            </g>
          );
        })}
        <circle className="pie-hub" cx={C} cy={C} r={R_IN - 8} onClick={close} />
      </svg>
      <div className="pie-text" aria-live="polite">
        {message ? <p>{message}</p> : hot >= 0 ? <p className="pie-tool">{items[hot]!.label}</p>
          : <><p className="pie-file">{names.length === 1 ? names[0] : `${names.length} files`}</p><p className="pie-hint">Pick a tool · Esc to close</p></>}
      </div>
    </div>
  );
}

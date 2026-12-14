import { useEffect, useMemo, useState, type KeyboardEvent as RKey } from "react";
import { baseName, desktop } from "./desktop";
import { Icon } from "./icons";
import { menuFor, type MenuItem } from "./quickmenu";
import { pretty } from "./shortcut";

// The round quick menu (Windows app). First wheel: what to do (Read, Compress, Pages...). Picking a category turns the
// same wheel into its choices. Every slice shows its name; the middle explains the slice under the pointer.
const SIZE = 440, C = SIZE / 2, R_OUT = 200, R_IN = 92, GAP = 0.016;

const pt = (r: number, a: number) => `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
function slice(a0: number, a1: number) {
  const big = a1 - a0 > Math.PI ? 1 : 0;
  return `M${pt(R_OUT, a0)} A${R_OUT} ${R_OUT} 0 ${big} 1 ${pt(R_OUT, a1)} L${pt(R_IN, a1)} A${R_IN} ${R_IN} 0 ${big} 0 ${pt(R_IN, a0)}Z`;
}
const FULL = `M${C} ${C - R_OUT}a${R_OUT} ${R_OUT} 0 1 1 -0.01 0Z M${C} ${C - R_IN}a${R_IN} ${R_IN} 0 1 0 0.01 0Z`;

/** Split a label into at most two lines at the space nearest the middle. */
function lines(label: string): string[] {
  if (label.length <= 11 || !label.includes(" ")) return [label];
  let best = -1;
  for (let i = 0; i < label.length; i++) if (label[i] === " " && (best < 0 || Math.abs(i - label.length / 2) < Math.abs(best - label.length / 2))) best = i;
  return [label.slice(0, best), label.slice(best + 1)];
}

export default function Ring() {
  const [paths, setPaths] = useState<string[]>([]);
  const [open, setOpen] = useState<MenuItem | null>(null); // the category being shown, or null for the first wheel
  const [hot, setHot] = useState(-1);
  const [shown, setShown] = useState(0); // bumps on every open, to replay the opening animation
  const [keys, setKeys] = useState("ctrl+alt+f");
  useEffect(() => { void desktop?.core.invoke<{ shortcut: string }>("get_shortcut").then((i) => setKeys(i.shortcut)); }, [shown]);

  const close = () => void desktop?.core.invoke("ring_close");
  const back = () => { setOpen(null); setHot(-1); };

  useEffect(() => {
    if (!desktop) return;
    const d = desktop;
    void d.core.invoke<string[]>("ring_files").then(setPaths);
    const off = d.event.listen<string[]>("ring-files", (e) => { setPaths(e.payload); setOpen(null); setHot(-1); setShown((n) => n + 1); });
    const blur = () => void d.core.invoke("ring_close");
    window.addEventListener("blur", blur);
    return () => { void off.then((f) => f()); window.removeEventListener("blur", blur); };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Backspace") { e.preventDefault(); if (open) back(); else close(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);

  const names = paths.map(baseName);
  const menu = useMemo(() => menuFor(names), [paths]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = open?.children ?? menu;

  const choose = (it: MenuItem) => {
    if (it.children) { setOpen(it); setHot(-1); return; }
    if (it.choice) void desktop?.core.invoke("ring_pick", { choice: it.choice });
  };
  const onKey = (e: RKey, it: MenuItem) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(it); } };

  const n = items.length, step = (2 * Math.PI) / Math.max(n, 1), rMid = (R_OUT + R_IN) / 2 + 4;
  const file = names.length === 1 ? names[0]! : `${names.length} files`;
  const empty = !names.length ? `Select a file in File Explorer, then press ${pretty(keys)}.` : !n ? "Nothing to do with this kind of file yet." : "";

  return (
    <div className="pie" key={`${shown}-${open?.label ?? ""}`} onMouseLeave={() => setHot(-1)}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="menu" aria-label={open ? open.label : "Quick menu"}>
        <circle className="pie-rim" cx={C} cy={C} r={R_OUT + 5} />
        {items.map((it, i) => {
          const a0 = -Math.PI / 2 - step / 2 + i * step, a1 = a0 + step, mid = (a0 + a1) / 2;
          const pop = hot === i ? 14 : 0;
          const x = C + rMid * Math.cos(mid), y = C + rMid * Math.sin(mid);
          const ls = lines(it.label);
          return (
            <g key={it.label} className={"pie-slice" + (hot === i ? " hot" : "")} role="menuitem" tabIndex={0} aria-label={`${it.label}. ${it.hint}`}
              style={{ transform: `translate(${pop * Math.cos(mid)}px, ${pop * Math.sin(mid)}px)`, animationDelay: `${i * 22}ms` }}
              onMouseEnter={() => setHot(i)} onFocus={() => setHot(i)} onClick={() => choose(it)} onKeyDown={(e) => onKey(e, it)}>
              <path d={n === 1 ? FULL : slice(a0 + GAP, a1 - GAP)} />
              <g transform={`translate(${x - 12} ${y - 26})`}><Icon name={it.icon} size={24} /></g>
              <text x={x} y={y + 12} textAnchor="middle">
                {ls.map((l, j) => <tspan key={j} x={x} dy={j ? 15 : 0}>{l}</tspan>)}
              </text>
              {it.children && <text className="pie-more" x={x} y={y + 14 + ls.length * 15} textAnchor="middle">›</text>}
            </g>
          );
        })}
        <circle className="pie-hub" cx={C} cy={C} r={R_IN - 7} onClick={() => (open ? back() : close())} />
      </svg>
      <div className="pie-text" aria-live="polite">
        {empty ? <p>{empty}</p>
          : hot >= 0 ? <><p className="pie-tool">{items[hot]!.label}</p><p className="pie-hint">{items[hot]!.hint}</p></>
          : open ? <><p className="pie-back">‹ Back</p><p className="pie-hint">{open.label} · Esc</p></>
          : <><p className="pie-file">{file}</p><p className="pie-hint">What do you want to do?</p></>}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState, type ReactNode } from "react";
import { FONT_GROUPS, FONTS, fontInfo, type FontStyle } from "../../../core/font-list";
import { cssFamily, useFaces } from "./fontface";
import { canFill } from "../../../core/shapes";
import { TOOLS } from "./EditToolbar";
import { ShapeBar, shapeName } from "./ShapeBar";
import { DEFAULTS, parseColor, resetPalette, rgbOf, setSlot, usePalette } from "./palette";
import type { Editor } from "./useEditor";

/** Font picker: every font's name written in that font, in groups. The font files load only while the list is open. */
function FontPicker({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const current = fontInfo(value);
  useFaces(open ? FONTS.map((f): [string, FontStyle] => [f.id, "r"]) : [[value, "r"]]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    box.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "center" });
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const shown = FONTS.filter((f) => !q.trim() || f.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="fp" ref={box} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } }}>
      <span className="opt-label">Font</span>
      <button type="button" className="fp-btn" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)} style={{ fontFamily: cssFamily(value) }}>
        {current?.name ?? value}<span className="fp-caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="fp-pop">
          <input className="text fp-search" type="search" placeholder={`Search ${FONTS.length} fonts`} aria-label="Search fonts" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={matchMedia("(pointer: fine)").matches} /* no keyboard popping up over the list on phones */ />
          <div className="fp-list" role="listbox" aria-label="Fonts">
            {FONT_GROUPS.map((g) => {
              const fonts = shown.filter((f) => f.group === g);
              return fonts.length ? (
                <div key={g} role="group" aria-label={g}>
                  <div className="fp-group">{g}</div>
                  {fonts.map((f) => (
                    <button key={f.id} type="button" role="option" aria-selected={f.id === value} className="fp-opt" style={{ fontFamily: cssFamily(f.id) }} onClick={() => { onPick(f.id); setOpen(false); setQ(""); }}>
                      {f.name}
                    </button>
                  ))}
                </div>
              ) : null;
            })}
            {!shown.length && <p className="muted fp-none">No font with that name.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/** The device's own colour chooser. The page follows while it is open; the colour is kept when it is closed. */
function Chooser({ value, onPick, onKeep, label, children }: { value: string; onPick: (c: string) => void; onKeep: (c: string) => void; label: string; children: ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  const keep = useRef(onKeep);
  keep.current = onKeep;
  useEffect(() => { // React's onChange is the browser's "input" event; "change", when the person is done, needs its own listener
    const el = input.current!, done = () => keep.current(el.value);
    el.addEventListener("change", done);
    return () => el.removeEventListener("change", done);
  }, []);
  return <span className="ed-choose">{children}<input ref={input} type="color" value={value} aria-label={label} title={label} onChange={(e) => onPick(e.target.value)} /></span>;
}

/** A colour written out. Takes hex or rgb(a) in either box; used on Enter or when leaving the box. */
function CodeBox({ name, text, onText }: { name: string; text: string; onText: (t: string) => boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const done = () => { if (draft === null) return; const ok = draft.trim() === text || onText(draft); setBad(!ok); if (ok) setDraft(null); };
  return (
    <label className="ed-code">{name}
      <input className={`text${bad ? " bad" : ""}`} value={draft ?? text} aria-invalid={bad} spellCheck={false} autoComplete="off" autoCapitalize="off" enterKeyHint="done"
        onFocus={(e) => e.target.select()} onChange={(e) => { setDraft(e.target.value); setBad(false); }} onBlur={done}
        onKeyDown={(e) => { if (e.key === "Enter") done(); if (e.key === "Escape") { setDraft(null); setBad(false); } }} />
    </label>
  );
}

/** "alpha" (0 to 1) only where see-through is possible: then the second box is RGBA and onPick may get a new alpha. */
function Colors({ value, onPick, label = "Colour", alpha }: { value: string; onPick: (c: string, a?: number) => void; label?: string; alpha?: number }) {
  const palette = usePalette(), now = value.toLowerCase();
  const [note, setNote] = useState("");
  // The slot a new colour goes into: the selected one (the last, when the colour in use is not in the palette). It stays put
  // while the chooser is open, even if the colour passes one that sits in another slot.
  const slot = useRef(DEFAULTS.length - 1), choosing = useRef(false);
  if (!choosing.current && palette.includes(now)) slot.current = palette.indexOf(now);
  const typed = (t: string) => {
    const c = parseColor(t);
    const solid = !!c && alpha === undefined && c.a !== undefined && c.a < 1;
    setNote(!c ? "Try #1f4fbf or 31, 79, 191" : solid ? "Only shapes can be see-through, so this is used as a solid colour." : "");
    if (!c) return false;
    onPick(c.hex, alpha === undefined || c.a === undefined ? undefined : Math.max(0.1, c.a));
    setSlot(slot.current, c.hex);
    return true;
  };
  return (
    <div role="group" aria-label={label}>
      <div className="ed-colors">
        {palette.map((c, i) => <button key={i} className={`ed-sw${now === c ? " on" : ""}`} style={{ background: c }} aria-label={`${label} ${c}`} aria-pressed={now === c} title={c} onClick={() => { choosing.current = false; onPick(c); }} />)}
      </div>
      <div className="ed-pair">
        <Chooser value={now} label="Put your own colour in place of the selected one" onPick={(c) => { choosing.current = true; onPick(c); }} onKeep={(c) => { choosing.current = false; setSlot(slot.current, c); }}><button type="button" className="btn" tabIndex={-1} aria-hidden="true">Change colour</button></Chooser>
        <button className="btn" disabled={palette.every((c, i) => c === DEFAULTS[i])} onClick={resetPalette} title="Bring back the normal palette">Defaults</button>
      </div>
      <div className="ed-codes">
        <CodeBox name="HEX" text={now} onText={typed} />
        <CodeBox name={alpha === undefined ? "RGB" : "RGBA"} text={rgbOf(now) + (alpha === undefined ? "" : ", " + Math.round(alpha * 100) / 100)} onText={typed} />
      </div>
      {note && <p className="muted pv-details" role="status">{note}</p>}
    </div>
  );
}

/** Settings of the selected shape, or of the next one to be drawn. */
function ShapePanel({ editor }: { editor: Editor }) {
  const s = editor.shapeNow, set = editor.setShape;
  const pair = (label: string, on: boolean, off: string, yes: string, pick: (v: boolean) => void) => (
    <>
      <span className="opt-label">{label}</span>
      <div className="ed-pair" role="group" aria-label={label}>
        <button className={`btn${on ? "" : " on"}`} aria-pressed={!on} onClick={() => pick(false)}>{off}</button>
        <button className={`btn${on ? " on" : ""}`} aria-pressed={on} onClick={() => pick(true)}>{yes}</button>
      </div>
    </>
  );
  return (
    <div className="ed-props ed-sprops">
      <h3 className="pv-h">{shapeName(s.shape)}</h3>
      <label className="opt">Thickness <output>{s.line}</output><input type="range" min={1} max={24} value={s.line} onChange={(e) => set({ line: Number(e.target.value) })} /></label>
      {pair("Line", s.dash, "Solid", "Dashed", (dash) => set({ dash }))}
      <span className="opt-label">Line colour</span>
      <Colors label="Line colour" value={s.color} alpha={s.opacity} onPick={(color, a) => set({ color, ...(a === undefined ? {} : { opacity: a }) })} />
      {canFill(s.shape) && pair("Inside", !!s.fill, "Blank", "Filled", (yes) => set({ fill: yes ? s.fill || "#ffeb3b" : "" }))}
      {canFill(s.shape) && s.fill && <Colors label="Inside colour" value={s.fill} alpha={s.opacity} onPick={(fill, a) => set({ fill, ...(a === undefined ? {} : { opacity: a }) })} />}
      <label className="opt">Opacity <output>{Math.round(s.opacity * 100)}%</output><input type="range" min={10} max={100} step={5} value={Math.round(s.opacity * 100)} onChange={(e) => set({ opacity: Number(e.target.value) / 100 })} /></label>
      {canFill(s.shape) && s.fill && <p className="notice" role="note">A filled shape hides what is under it from view only. The words stay in the file, and anyone can copy them out.</p>}
    </div>
  );
}

/** The right-hand panel while editing: properties of the selected change. */
export function EditPanel({ editor }: { editor: Editor }) {
  const m = editor.marks.find((x) => x.id === editor.selectedId);
  const n = editor.marks.length;
  return (
    <>
      <h2 className="pv-h">Edit this PDF</h2>
      <p className="muted pv-details">{n === 0 ? "No changes yet." : `${n} change${n === 1 ? "" : "s"}${editor.dirty ? ", not saved" : ", saved"}.`}</p>
      {!m && editor.tool !== "shape" && <p className="muted pv-details">Save makes a new file; your original stays as it was. Changed words are taken out of the new file for good; other edits are drawn on top.</p>}

      {editor.shapesOpen && <><p className="muted pv-details">{TOOLS.find((t) => t.id === "shape")!.hint}</p><ShapeBar editor={editor} /></>}
      {(m?.t === "shape" || (!m && editor.tool === "shape")) && <ShapePanel editor={editor} />}
      {!m && editor.tool !== "shape" && <p className="muted pv-details">{TOOLS.find((t) => t.id === editor.tool)!.hint}</p>}

      {m?.t === "replace" && (
        <div className="ed-props">
          <h3 className="pv-h">Changed words</h3>
          <p className="pv-details"><span className="muted">Was:</span> {m.original}<br /><span className="muted">Now:</span> {m.text || <em>removed</em>}</p>
          <button className="btn" onClick={() => editor.setWordEdit({ page: m.page, from: 0, to: 0, markId: m.id, text: m.text })}>Change the text</button>
          <FontPicker value={m.font} onPick={(id) => editor.tweak(m.id, { font: id })} />
          <div className="ed-row">
            <label className="opt">Size
              <input className="text" type="number" min={1} max={300} step={0.5} value={Math.round(m.size * 10) / 10} onChange={(e) => editor.tweak(m.id, { size: Math.min(300, Math.max(1, Number(e.target.value) || m.size)) })} />
            </label>
            <button className={`btn${m.bold ? " on" : ""}`} aria-pressed={!!m.bold} disabled={!fontInfo(m.font)?.styles.includes("b")} onClick={() => editor.tweak(m.id, { bold: !m.bold })}><b>B</b></button>
            <button className={`btn${m.italic ? " on" : ""}`} aria-pressed={!!m.italic} disabled={!fontInfo(m.font)?.styles.includes("i")} onClick={() => editor.tweak(m.id, { italic: !m.italic })}><i>I</i></button>
          </div>
          <Colors value={m.color} onPick={(c) => editor.tweak(m.id, { color: c })} />
          <p className="muted pv-details">The font, size and colour were matched to the original words. Adjust them if they look different.</p>
        </div>
      )}

      {m?.t === "text" && (
        <div className="ed-props">
          <h3 className="pv-h">Text</h3>
          <FontPicker value={m.font} onPick={(id) => editor.tweak(m.id, { font: id })} />
          <div className="ed-row">
            <label className="opt">Size
              <input className="text" type="number" min={4} max={300} value={m.size} onChange={(e) => editor.tweak(m.id, { size: Math.min(300, Math.max(4, Number(e.target.value) || 12)) })} />
            </label>
            <button className={`btn${m.bold ? " on" : ""}`} aria-pressed={!!m.bold} disabled={!fontInfo(m.font)?.styles.includes("b")} title={fontInfo(m.font)?.styles.includes("b") ? "Bold" : "This font has no bold"} onClick={() => editor.tweak(m.id, { bold: !m.bold })}><b>B</b></button>
            <button className={`btn${m.italic ? " on" : ""}`} aria-pressed={!!m.italic} disabled={!fontInfo(m.font)?.styles.includes("i")} title={fontInfo(m.font)?.styles.includes("i") ? "Italic" : "This font has no italic"} onClick={() => editor.tweak(m.id, { italic: !m.italic })}><i>I</i></button>
          </div>
          <Colors value={m.color} onPick={(c) => editor.tweak(m.id, { color: c })} />
          <p className="muted pv-details">Text uses English letters for now (the rupee sign and Hindi are not available yet). Fonts are built into the app; the one you pick is saved inside the new PDF.</p>
        </div>
      )}
      {m?.t === "cover" && (
        <div className="ed-props">
          <h3 className="pv-h">Cover</h3>
          <Colors value={m.color} onPick={(c) => editor.tweak(m.id, { color: c })} />
          <p className="notice" role="note">A cover hides what is under it from view only. The words are still inside the file, and anyone can copy them out. It is not a way to remove private information.</p>
        </div>
      )}
      {m?.t === "highlight" && (
        <div className="ed-props">
          <h3 className="pv-h">Highlight</h3>
          <Colors value={m.color} onPick={(c) => editor.tweak(m.id, { color: c })} />
        </div>
      )}
      {m && (
        <div className="ed-pair">
          {editor.canCopy && <button className="btn" title="Duplicate (Ctrl+D)" onClick={editor.duplicate}>Duplicate</button>}
          <button className="btn" onClick={() => editor.remove(m.id)}>Delete</button>
        </div>
      )}
    </>
  );
}

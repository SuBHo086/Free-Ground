import { useEffect, useRef, useState } from "react";
import { FONT_GROUPS, FONTS, fontInfo, type FontStyle } from "../../../core/font-list";
import { cssFamily, useFaces } from "./fontface";
import type { Editor } from "./useEditor";

const TEXT_COLORS = ["#000000", "#c0392b", "#1f4fbf", "#1b7f3b", "#6a1b9a", "#ffffff"];
const COVER_COLORS = ["#ffffff", "#f5f0e6", "#e0e0e0", "#000000"];
const HIGHLIGHT_COLORS = ["#ffeb3b", "#7cfc9a", "#ff9ecb", "#7fd4ff", "#ffb347"];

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

function Colors({ value, choices, onPick }: { value: string; choices: string[]; onPick: (c: string) => void }) {
  return (
    <div className="ed-colors" role="group" aria-label="Colour">
      {choices.map((c) => (
        <button key={c} className={`ed-sw${value.toLowerCase() === c ? " on" : ""}`} style={{ background: c }} aria-label={`Colour ${c}`} aria-pressed={value.toLowerCase() === c} onClick={() => onPick(c)} />
      ))}
      <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"} onChange={(e) => onPick(e.target.value)} aria-label="Pick another colour" />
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
      <p className="muted pv-details">Save makes a new file; your original stays as it was. Changed words are taken out of the new file for good; other edits are drawn on top.</p>

      {!m && <p className="muted pv-details">Pick a tool above, then click or drag on a page. To change something, use Select and click it.</p>}

      {m?.t === "replace" && (
        <div className="ed-props">
          <h3 className="pv-h">Changed words</h3>
          <p className="pv-details"><span className="muted">Was:</span> {m.original}<br /><span className="muted">Now:</span> {m.text || <em>removed</em>}</p>
          <button className="btn" onClick={() => editor.setWordEdit({ page: m.page, from: 0, to: 0, markId: m.id, text: m.text })}>Change the text</button>
          <FontPicker value={m.font} onPick={(id) => editor.update(m.id, { font: id })} />
          <div className="ed-row">
            <label className="opt">Size
              <input className="text" type="number" min={1} max={300} step={0.5} value={Math.round(m.size * 10) / 10} onChange={(e) => editor.update(m.id, { size: Math.min(300, Math.max(1, Number(e.target.value) || m.size)) })} />
            </label>
            <button className={`btn${m.bold ? " on" : ""}`} aria-pressed={!!m.bold} disabled={!fontInfo(m.font)?.styles.includes("b")} onClick={() => editor.update(m.id, { bold: !m.bold })}><b>B</b></button>
            <button className={`btn${m.italic ? " on" : ""}`} aria-pressed={!!m.italic} disabled={!fontInfo(m.font)?.styles.includes("i")} onClick={() => editor.update(m.id, { italic: !m.italic })}><i>I</i></button>
          </div>
          <Colors value={m.color} choices={TEXT_COLORS} onPick={(c) => editor.update(m.id, { color: c })} />
          <p className="muted pv-details">The font, size and colour were matched to the original words. Adjust them if they look different.</p>
        </div>
      )}

      {m?.t === "text" && (
        <div className="ed-props">
          <h3 className="pv-h">Text</h3>
          <FontPicker value={m.font} onPick={(id) => editor.update(m.id, { font: id })} />
          <div className="ed-row">
            <label className="opt">Size
              <input className="text" type="number" min={4} max={300} value={m.size} onChange={(e) => editor.update(m.id, { size: Math.min(300, Math.max(4, Number(e.target.value) || 12)) })} />
            </label>
            <button className={`btn${m.bold ? " on" : ""}`} aria-pressed={!!m.bold} disabled={!fontInfo(m.font)?.styles.includes("b")} title={fontInfo(m.font)?.styles.includes("b") ? "Bold" : "This font has no bold"} onClick={() => editor.update(m.id, { bold: !m.bold })}><b>B</b></button>
            <button className={`btn${m.italic ? " on" : ""}`} aria-pressed={!!m.italic} disabled={!fontInfo(m.font)?.styles.includes("i")} title={fontInfo(m.font)?.styles.includes("i") ? "Italic" : "This font has no italic"} onClick={() => editor.update(m.id, { italic: !m.italic })}><i>I</i></button>
          </div>
          <Colors value={m.color} choices={TEXT_COLORS} onPick={(c) => editor.update(m.id, { color: c })} />
          <p className="muted pv-details">Text uses English letters for now (the rupee sign and Hindi are not available yet). Fonts are built into the app; the one you pick is saved inside the new PDF.</p>
        </div>
      )}
      {m?.t === "cover" && (
        <div className="ed-props">
          <h3 className="pv-h">Cover</h3>
          <Colors value={m.color} choices={COVER_COLORS} onPick={(c) => editor.update(m.id, { color: c })} />
          <p className="notice" role="note">A cover hides what is under it from view only. The words are still inside the file, and anyone can copy them out. It is not a way to remove private information.</p>
        </div>
      )}
      {m?.t === "highlight" && (
        <div className="ed-props">
          <h3 className="pv-h">Highlight</h3>
          <Colors value={m.color} choices={HIGHLIGHT_COLORS} onPick={(c) => editor.update(m.id, { color: c })} />
        </div>
      )}
      {m && <button className="btn" onClick={() => editor.remove(m.id)}>Delete this change</button>}
    </>
  );
}

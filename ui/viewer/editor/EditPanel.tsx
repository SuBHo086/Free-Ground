import { FONT_FAMILIES, type FontFamily } from "../../../core/edit-ops";
import type { Editor } from "./useEditor";

const TEXT_COLORS = ["#000000", "#c0392b", "#1f4fbf", "#1b7f3b", "#6a1b9a", "#ffffff"];
const COVER_COLORS = ["#ffffff", "#f5f0e6", "#e0e0e0", "#000000"];
const HIGHLIGHT_COLORS = ["#ffeb3b", "#7cfc9a", "#ff9ecb", "#7fd4ff", "#ffb347"];
const FONT_LABEL: Record<FontFamily, string> = { helvetica: "Helvetica (sans-serif)", times: "Times (serif)", courier: "Courier (typewriter)" };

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
      <p className="muted pv-details">Your original text and pictures are never changed: edits are drawn on top, and Save makes a new file.</p>

      {!m && <p className="muted pv-details">Pick a tool above, then click or drag on a page. To change something, use Select and click it.</p>}

      {m?.t === "text" && (
        <div className="ed-props">
          <h3 className="pv-h">Text</h3>
          <label className="opt">Font
            <select value={m.font} onChange={(e) => editor.update(m.id, { font: e.target.value as FontFamily })}>
              {FONT_FAMILIES.map((f) => <option key={f} value={f}>{FONT_LABEL[f]}</option>)}
            </select>
          </label>
          <div className="ed-row">
            <label className="opt">Size
              <input className="text" type="number" min={4} max={300} value={m.size} onChange={(e) => editor.update(m.id, { size: Math.min(300, Math.max(4, Number(e.target.value) || 12)) })} />
            </label>
            <button className={`btn${m.bold ? " on" : ""}`} aria-pressed={!!m.bold} onClick={() => editor.update(m.id, { bold: !m.bold })}><b>B</b></button>
            <button className={`btn${m.italic ? " on" : ""}`} aria-pressed={!!m.italic} onClick={() => editor.update(m.id, { italic: !m.italic })}><i>I</i></button>
          </div>
          <Colors value={m.color} choices={TEXT_COLORS} onPick={(c) => editor.update(m.id, { color: c })} />
          <p className="muted pv-details">Text uses English letters for now (the rupee sign and Hindi are not available yet). The font is the closest standard one, not the PDF's own.</p>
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

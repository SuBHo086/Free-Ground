import type { Editor, Tool } from "./useEditor";
import { Icon } from "../../icons";
import { PickedBar, ShapeBar } from "./ShapeBar";

export const TOOLS: { id: Tool; label: string; icon: string; hint: string }[] = [
  { id: "select", label: "Select", icon: "pointer", hint: "Click a change to select, move or resize it. Double-click text to edit it." },
  { id: "words", label: "Edit words", icon: "pencil", hint: "Tap a word to change it. With a mouse, drag across words on one line." },
  { id: "text", label: "Text", icon: "type", hint: "Click on the page, or drag a box, then type." },
  { id: "cover", label: "Cover", icon: "box", hint: "Drag over something to cover it with a patch." },
  { id: "highlight", label: "Highlight", icon: "marker", hint: "Drag over words to highlight them." },
  { id: "shape", label: "Shapes", icon: "shapes", hint: "Pick a shape and drag on the page. Hold Shift for a square, a circle or a straight line." },
];

export function EditToolbar({ editor, onDone, onStyle }: { editor: Editor; onDone: () => void; onStyle: () => void }) {
  return (
    <div className="pv-edit" role="toolbar" aria-label="Edit tools">
      <div className="ed-tools" role="group" aria-label="Tool">
        {TOOLS.map((t) => (
          <button key={t.id} className={`btn ed-tool${editor.tool === t.id ? " on" : ""}`} aria-pressed={editor.tool === t.id} title={t.hint} onClick={() => (t.id === "shape" ? editor.pickShape(editor.shapeNow.shape) : editor.pickTool(t.id))}>
            <Icon name={t.icon} size={18} /> {t.label}
          </button>
        ))}
      </div>
      <button className="icon" onClick={editor.undo} disabled={!editor.canUndo} aria-label="Undo (Ctrl+Z)" title="Undo (Ctrl+Z)"><Icon name="undo" size={18} /></button>
      <button className="icon" onClick={editor.redo} disabled={!editor.canRedo} aria-label="Redo (Ctrl+Y)" title="Redo (Ctrl+Y)"><Icon name="redo" size={18} /></button>
      <button className="icon ed-copy" onClick={editor.copy} disabled={!editor.canCopy} aria-label="Copy (Ctrl+C)" title="Copy (Ctrl+C)"><Icon name="copy" size={18} /></button>
      <button className="icon ed-paste" onClick={editor.paste} disabled={!editor.canPaste} aria-label="Paste (Ctrl+V)" title="Paste (Ctrl+V)"><Icon name="paste" size={18} /></button>
      <span className="ed-spacer" />
      <button className="btn primary" onClick={() => void editor.save()} disabled={editor.marks.length === 0 || editor.saving}>
        {editor.saving ? "Saving…" : "Save a copy"}
      </button>
      <button className="btn ed-done" onClick={onDone}>Done</button>
      {editor.shapesOpen && <ShapeBar editor={editor} onStyle={onStyle} />}
      {editor.picked && editor.tool === "select" && !editor.editingId && <PickedBar editor={editor} onStyle={onStyle} />}
      {editor.message && <span className={`ed-msg ${editor.message.error ? "error" : "saved"}`} role={editor.message.error ? "alert" : "status"}>{editor.message.text}</span>}
    </div>
  );
}

import type { Editor, Tool } from "./useEditor";
import { Icon } from "../../icons";

const TOOLS: { id: Tool; label: string; icon: string; hint: string }[] = [
  { id: "select", label: "Select", icon: "pointer", hint: "Click a change to select, move or resize it. Double-click text to edit it." },
  { id: "words", label: "Edit words", icon: "pencil", hint: "Tap a word to change it. With a mouse, drag across words on one line." },
  { id: "text", label: "Text", icon: "type", hint: "Click on the page, or drag a box, then type." },
  { id: "cover", label: "Cover", icon: "box", hint: "Drag over something to cover it with a patch." },
  { id: "highlight", label: "Highlight", icon: "marker", hint: "Drag over words to highlight them." },
];

export function EditToolbar({ editor, onDone }: { editor: Editor; onDone: () => void }) {
  const hint = TOOLS.find((t) => t.id === editor.tool)!.hint;
  return (
    <div className="pv-edit" role="toolbar" aria-label="Edit tools">
      <div className="ed-tools" role="group" aria-label="Tool">
        {TOOLS.map((t) => (
          <button key={t.id} className={`btn ed-tool${editor.tool === t.id ? " on" : ""}`} aria-pressed={editor.tool === t.id} title={t.hint} onClick={() => editor.setTool(t.id)}>
            <Icon name={t.icon} size={18} /> {t.label}
          </button>
        ))}
      </div>
      <button className="icon" onClick={editor.undo} disabled={!editor.canUndo} aria-label="Undo (Ctrl+Z)" title="Undo (Ctrl+Z)"><Icon name="undo" size={18} /></button>
      <button className="icon" onClick={editor.redo} disabled={!editor.canRedo} aria-label="Redo (Ctrl+Y)" title="Redo (Ctrl+Y)"><Icon name="redo" size={18} /></button>
      <span className="ed-hint muted">{hint}</span>
      <span className="ed-spacer" />
      <button className="btn primary" onClick={() => void editor.save()} disabled={editor.marks.length === 0 || editor.saving}>
        {editor.saving ? "Saving…" : "Save a copy"}
      </button>
      <button className="btn" onClick={onDone}>Done</button>
      {editor.message && <span className={`ed-msg ${editor.message.error ? "error" : "saved"}`} role={editor.message.error ? "alert" : "status"}>{editor.message.text}</span>}
    </div>
  );
}

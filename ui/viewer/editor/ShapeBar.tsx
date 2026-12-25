import { canFill, SHAPES, type Shape } from "../../../core/shapes";
import { Icon } from "../../icons";
import type { Editor } from "./useEditor";

const NAMES: Record<Shape, string> = { rect: "Rectangle", ellipse: "Circle", triangle: "Triangle", star: "Star", line: "Line", arrow: "Arrow", tick: "Tick", pen: "Pen" };
export const shapeName = (s: Shape) => NAMES[s];

/** Phones: what can be done with the selected thing, floating above the tools. */
export function PickedBar({ editor, onStyle }: { editor: Editor; onStyle: () => void }) {
  return (
    <div className="ed-picked" role="group" aria-label="Selected">
      <button className="btn" onClick={onStyle}><span className="ed-dot" style={{ borderColor: editor.picked!.color }} aria-hidden="true" />Style</button>
      {editor.canCopy && <button className="btn" onClick={editor.copy}><Icon name="copy" size={18} />Copy</button>}
      {editor.canCopy && <button className="btn" onClick={editor.duplicate}><Icon name="plus" size={18} />Duplicate</button>}
      <button className="btn" onClick={() => editor.remove(editor.picked!.id)}><Icon name="trash" size={18} />Delete</button>
    </div>
  );
}

/** The shapes to pick from: in the side panel on a computer, floating above the tools on a phone (there the last button opens the settings). */
export function ShapeBar({ editor, onStyle }: { editor: Editor; onStyle?: () => void }) {
  const drawing = editor.tool === "shape";
  const s = editor.shapeNow;
  return (
    <div className="ed-shapes" role="group" aria-label="Shape">
      {SHAPES.map((k) => {
        const on = drawing && s.shape === k;
        return <button key={k} className={`icon${on ? " on" : ""}`} aria-pressed={on} aria-label={NAMES[k]} title={NAMES[k]} onClick={() => editor.pickShape(k)}><Icon name={"s-" + k} size={20} /></button>;
      })}
      {onStyle && <button className="btn ed-style" onClick={onStyle} aria-label="Colour, thickness and more">
        <span className="ed-dot" style={{ borderColor: s.color, background: canFill(s.shape) && s.fill ? s.fill : "transparent" }} aria-hidden="true" /><span>Style</span>
      </button>}
    </div>
  );
}

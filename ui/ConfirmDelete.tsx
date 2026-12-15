import { useEffect, useRef, useState } from "react";
import { formatSize } from "./format";

// The one place every delete is confirmed. It names what will go, says what "for good" means, and starts on Cancel,
// so nothing is deleted by an accidental tap. Used by Browse, the Trash screen and "delete the original after saving".

export type How = "trash" | "remove";
export interface Doomed { name: string; size: number }

export function ConfirmDelete({ items, allowTrash = true, onCancel, onConfirm, forGood = false, warning }: {
  warning?: string; // an extra line to read before choosing
  items: Doomed[];
  allowTrash?: boolean; // false in the Trash screen: there, deleting is always for good
  forGood?: boolean; // wording for files already in the trash
  onCancel: () => void;
  onConfirm: (how: How) => void;
}) {
  const [how, setHow] = useState<How>(allowTrash ? "trash" : "remove");
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { cancel.current?.focus(); }, []);
  const total = items.reduce((s, i) => s + i.size, 0);
  const n = items.length;
  const shown = items.slice(0, 5);
  const trashing = how === "trash";
  return (
    <div className="dlg-back" onClick={onCancel}>
      <div className="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}>
        <h2 id="dlg-t">{trashing ? "Move" : "Delete"} {n === 1 ? "this file" : `${n} files`} ({formatSize(total)}){trashing ? " to the Trash?" : forGood ? " for good?" : "?"}</h2>
        <ul className="dlg-list">
          {shown.map((i, k) => <li key={k}>{i.name}</li>)}
          {n > shown.length && <li className="muted">and {n - shown.length} more</li>}
        </ul>
        {warning && <p className="dlg-warn" role="note">{warning}</p>}
        {allowTrash && (
          <fieldset className="dlg-how">
            <label className="opt"><input type="radio" name="how" checked={trashing} onChange={() => setHow("trash")} /> Move to Free Ground Trash <span className="muted">(you can restore it)</span></label>
            <label className="opt"><input type="radio" name="how" checked={!trashing} onChange={() => setHow("remove")} /> Delete for good <span className="muted">(cannot be undone)</span></label>
          </fieldset>
        )}
        {!trashing && <p className="dlg-warn" role="note">This cannot be undone. {n === 1 ? "The file" : "The files"} will be gone from this phone.</p>}
        <div className="dlg-btns">
          <button ref={cancel} className="btn" onClick={onCancel}>Cancel</button>
          <button className={`btn ${trashing ? "primary" : "danger"}`} onClick={() => onConfirm(how)}>{trashing ? "Move to Trash" : "Delete for good"}</button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";

// The one place every delete is confirmed. Short on purpose: what goes, where it goes, two buttons. It starts on
// Cancel, so nothing is deleted by an accidental tap. "Delete permanently" hides behind a small link.

export type How = "trash" | "remove";
export interface Doomed { name: string; size: number }

export function ConfirmDelete({ items, allowTrash = true, onCancel, onConfirm, note }: {
  items: Doomed[];
  allowTrash?: boolean; // false in the Trash screen: there, deleting is always permanent
  note?: string; // one extra short line, e.g. "Check your new file was saved first."
  onCancel: () => void;
  onConfirm: (how: How) => void;
}) {
  const [forGood, setForGood] = useState(!allowTrash);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { cancel.current?.focus(); }, []);
  const n = items.length;
  const shown = items.slice(0, 3);
  return (
    <div className="dlg-back" onClick={onCancel}>
      <div className="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}>
        <h2 id="dlg-t">{forGood ? "Delete permanently?" : n === 1 ? "Delete this file?" : `Delete ${n} files?`}</h2>
        <ul className="dlg-list">
          {shown.map((i, k) => <li key={k}>{i.name}</li>)}
          {n > shown.length && <li className="muted">+ {n - shown.length} more</li>}
        </ul>
        {note && <p className="dlg-line">{note}</p>}
        <p className={forGood ? "dlg-line dlg-warn" : "dlg-line muted"}>{forGood ? "This can't be undone." : n === 1 ? "It goes to Trash, where you can restore it." : "They go to Trash, where you can restore them."}</p>
        <div className="dlg-btns">
          <button ref={cancel} className="btn" onClick={onCancel}>Cancel</button>
          <button className={`btn ${forGood ? "danger" : "primary"}`} onClick={() => onConfirm(forGood ? "remove" : "trash")}>{forGood ? "Delete permanently" : "Delete"}</button>
        </div>
        {allowTrash && <button className="dlg-link" onClick={() => setForGood(!forGood)}>{forGood ? "Move to Trash instead" : "Delete permanently instead"}</button>}
      </div>
    </div>
  );
}

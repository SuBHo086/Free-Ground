import { useCallback, useEffect, useState } from "react";
import { allFiles, canBrowse, deleteSummary, setScanCache, type TrashItem } from "./allfiles";
import { ConfirmDelete } from "./ConfirmDelete";
import { FileIcon } from "./FileIcon";
import { Icon } from "./icons";
import { formatSize } from "./format";

// Free Ground Trash (Android): files moved here from Browse wait until you restore them or delete them for good.
// Nothing here is ever emptied by itself.
const when = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const folderOf = (p: string) => p.slice(0, p.lastIndexOf("/")).replace(/^\/storage\/emulated\/0/, "Phone storage");

export default function Trash() {
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [note, setNote] = useState("");
  const [ask, setAsk] = useState<TrashItem[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    allFiles.trashList().then((r) => setItems(r.items.sort((a, b) => b.deleted - a.deleted))).catch((e: Error) => { setItems([]); setNote(e.message); });
  }, []);
  useEffect(() => { if (canBrowse) load(); }, [load]);

  if (!canBrowse) return <main><p className="empty">The Trash is only in the Android app.</p></main>;
  const chosen = (items ?? []).filter((i) => sel.has(i.id));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const restore = async (list: TrashItem[]) => {
    setBusy(true); setNote("");
    try {
      const r = await allFiles.restore({ ids: list.map((i) => i.id) });
      setScanCache(null); // Browse looks again, so the restored files show up
      setNote(deleteSummary("Put back", r));
      setSel(new Set());
      load();
    } catch (e) { setNote((e as Error).message); } finally { setBusy(false); }
  };
  const erase = async (list: TrashItem[]) => {
    setAsk(null); setBusy(true); setNote("");
    try {
      const r = await allFiles.emptyTrash({ ids: list.map((i) => i.id) });
      setNote(deleteSummary("Deleted for good:", r));
      setSel(new Set());
      load();
    } catch (e) { setNote((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <main>
      <a className="back linklike" href="#/browse">← Back to Browse</a>
      <p className="display">Trash.</p>
      <p className="muted">Files you moved here stay until you restore them or delete them for good. Nothing is removed automatically.</p>
      {note && <p className="notice narrow" role="status" aria-live="polite">{note}</p>}
      {items === null && <p className="muted">Loading…</p>}
      {items && items.length === 0 && <p className="empty">The Trash is empty.</p>}
      {items && items.length > 0 && (
        <>
          <div className="row sel-bar" role="group" aria-label="Choose files">
            <span className="sel-n" aria-live="polite"><strong>{chosen.length}</strong> selected</span>
            <button className="btn" onClick={() => setSel(new Set(items.map((i) => i.id)))}>Select all ({items.length})</button>
            <button className="btn" disabled={!chosen.length} onClick={() => setSel(new Set())}>Clear</button>
          </div>
          <div className="row sel-bar trash-bar">
            <button className="btn primary" disabled={!chosen.length || busy} onClick={() => void restore(chosen)}>Restore</button>
            <button className="btn danger" disabled={!chosen.length || busy} onClick={() => setAsk(chosen)}>Delete for good…</button>
            <button className="btn ghost" disabled={busy} onClick={() => setAsk(items)}>Empty Trash…</button>
          </div>
          <ul className="browse-list">
            {items.map((i) => (
              <li key={i.id}>
                <button className="browse-row" aria-pressed={sel.has(i.id)} onClick={() => toggle(i.id)}>
                  <input type="checkbox" className="sel-box" checked={sel.has(i.id)} readOnly tabIndex={-1} aria-hidden="true" />
                  <span className="browse-ic"><FileIcon name={i.name} size={30} /></span>
                  <span className="browse-name">{i.name}<span className="muted browse-sub">{formatSize(i.size)} · deleted {when(i.deleted)}</span><span className="muted browse-sub">from {folderOf(i.orig)}</span></span>
                </button>
                <button className="icon browse-restore" aria-label={`Restore ${i.name}`} disabled={busy} onClick={() => void restore([i])}><Icon name="undo" size={18} /></button>
                <button className="icon browse-del" aria-label={`Delete ${i.name} for good`} disabled={busy} onClick={() => setAsk([i])}><Icon name="trash" size={18} /></button>
              </li>
            ))}
          </ul>
        </>
      )}
      {ask && <ConfirmDelete items={ask.map((i) => ({ name: i.name, size: i.size }))} allowTrash={false} forGood onCancel={() => setAsk(null)} onConfirm={() => void erase(ask)} />}
    </main>
  );
}

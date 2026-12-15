import { useCallback, useEffect, useState } from "react";
import { allFiles, canBrowse, setScanCache, type TrashItem } from "./allfiles";
import { BackLink } from "./BackLink";
import { showToast } from "./toast";
import { ConfirmDelete } from "./ConfirmDelete";
import { FileIcon } from "./FileIcon";
import { formatSize } from "./format";

// Free Ground Trash (Android): files moved here from Browse wait until you restore them or delete them for good.
// Nothing here is ever emptied by itself.
const when = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const folderOf = (p: string) => p.slice(0, p.lastIndexOf("/")).replace(/^\/storage\/emulated\/0/, "Phone storage");

export default function Trash() {
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [ask, setAsk] = useState<TrashItem[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    allFiles.trashList().then((r) => setItems(r.items.sort((a, b) => b.deleted - a.deleted))).catch((e: Error) => { setItems([]); showToast(e.message); });
  }, []);
  useEffect(() => { if (canBrowse) load(); }, [load]);

  if (!canBrowse) return <main><p className="empty">The Trash is only in the Android app.</p></main>;
  const chosen = (items ?? []).filter((i) => sel.has(i.id));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const restore = async (list: TrashItem[]) => {
    setBusy(true);
    try {
      const r = await allFiles.restore({ ids: list.map((i) => i.id) });
      setScanCache(null); // Browse looks again, so the restored files show up
      showToast(r.failed.length ? `${r.failed.length} couldn't be restored.` : r.done.length === 1 ? "Restored" : `${r.done.length} files restored`);
      setSel(new Set());
      load();
    } catch (e) { showToast((e as Error).message); } finally { setBusy(false); }
  };
  const erase = async (list: TrashItem[]) => {
    setAsk(null); setBusy(true);
    try {
      const r = await allFiles.emptyTrash({ ids: list.map((i) => i.id) });
      showToast(r.failed.length ? `${r.failed.length} couldn't be deleted.` : r.done.length === 1 ? "Deleted permanently" : `${r.done.length} files deleted permanently`);
      setSel(new Set());
      load();
    } catch (e) { showToast((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <main>
      <BackLink fallback="#/browse" />
      <p className="display">Trash.</p>
      {items === null && <p className="muted">Loading…</p>}
      {items && items.length === 0 && <p className="empty">The Trash is empty.</p>}
      {items && items.length > 0 && (
        <>
          <div className="row sel-bar" role="group" aria-label="Choose files">
            <span className="sel-n" aria-live="polite"><strong>{chosen.length}</strong> selected</span>
            <button className="btn" onClick={() => setSel(new Set(items.map((i) => i.id)))}>Select all ({items.length})</button>
            <button className="btn" disabled={!chosen.length} onClick={() => setSel(new Set())}>Clear</button>
          </div>
          <ul className="browse-list">
            {items.map((i) => (
              <li key={i.id}>
                <button className="browse-row" aria-pressed={sel.has(i.id)} onClick={() => toggle(i.id)}>
                  <input type="checkbox" className="sel-box" checked={sel.has(i.id)} readOnly tabIndex={-1} aria-hidden="true" />
                  <span className="browse-ic"><FileIcon name={i.name} size={30} /></span>
                  <span className="browse-name">{i.name}<span className="muted browse-sub">{formatSize(i.size)} · deleted {when(i.deleted)}</span><span className="muted browse-sub">from {folderOf(i.orig)}</span></span>
                </button>
              </li>
            ))}
          </ul>
          <div className="row sel-bar trash-bar trash-end">
            <button className="btn primary" disabled={!chosen.length || busy} onClick={() => void restore(chosen)}>Restore</button>
            <button className="btn danger" disabled={!chosen.length || busy} onClick={() => setAsk(chosen)}>Delete…</button>
            <button className="btn ghost" disabled={busy} onClick={() => setAsk(items)}>Empty Trash…</button>
          </div>
        </>
      )}
      {ask && <ConfirmDelete items={ask.map((i) => ({ name: i.name, size: i.size }))} allowTrash={false} onCancel={() => setAsk(null)} onConfirm={() => void erase(ask)} />}
    </main>
  );
}

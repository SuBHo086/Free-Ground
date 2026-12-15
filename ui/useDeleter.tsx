import { useState, type ReactNode } from "react";
import { allFiles, setScanCache, scanCache, type DeleteResult } from "./allfiles";
import { ConfirmDelete, type Doomed, type How } from "./ConfirmDelete";
import { showToast } from "./toast";

export interface Victim extends Doomed { path: string }

/**
 * Ask, then delete. `request(files)` opens the short confirm box; on Delete the files move to Trash (or are deleted for
 * good if chosen), and a message bar tells what happened, with Undo when they went to Trash.
 */
export function useDeleter(opts: { onGone?: (paths: string[]) => void; onRestored?: () => void; note?: string } = {}) {
  const [asking, setAsking] = useState<Victim[] | null>(null);
  const [busy, setBusy] = useState(false);

  const finish = (list: Victim[], how: How, r: DeleteResult) => {
    const gone = new Set(r.done);
    if (scanCache) setScanCache({ ...scanCache, files: scanCache.files.filter((d) => !gone.has(d.path)) });
    if (r.done.length) opts.onGone?.(r.done);
    const nameOf = (p: string) => p.slice(p.lastIndexOf("/") + 1);
    const what = r.done.length === 1 ? nameOf(r.done[0]!) : `${r.done.length} files`;
    const bad = r.failed.length ? `${r.failed.length} couldn't be deleted${r.failed.length === 1 ? `: ${nameOf(r.failed[0]!.path)} (${r.failed[0]!.reason})` : "."}` : "";
    const ids = (r.moved ?? []).map((m) => m.id);
    if (!r.done.length) return showToast(bad || "Nothing was deleted.");
    const text = `${what} ${how === "trash" ? "moved to Trash" : "deleted permanently"}${bad ? `. ${bad}` : ""}`;
    showToast(text, how === "trash" && ids.length ? {
      label: "Undo",
      run: () => void allFiles.restore({ ids }).then(() => { setScanCache(null); opts.onRestored?.(); showToast("Restored"); }).catch(() => showToast("Couldn't restore. Look in Trash.")),
    } : undefined);
    void list;
  };

  const run = async (how: How) => {
    const list = asking;
    setAsking(null);
    if (!list) return;
    setBusy(true);
    try {
      const paths = list.map((d) => d.path);
      finish(list, how, await (how === "trash" ? allFiles.trash({ paths }) : allFiles.remove({ paths })));
    } catch (e) {
      showToast((e as Error).message || "The files couldn't be deleted.");
    } finally {
      setBusy(false);
    }
  };

  const ui: ReactNode = asking && <ConfirmDelete items={asking} note={opts.note} onCancel={() => setAsking(null)} onConfirm={(h) => void run(h)} />;
  return { request: (list: Victim[]) => { if (list.length) setAsking(list); }, ui, busy };
}

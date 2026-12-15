import { useCallback, useEffect, useMemo, useState } from "react";
import { allFiles, base64ToBytes, canBrowse, deleteSummary, DOC_EXTS, DOC_TYPES, lastFolder, loadMode, markFromBrowse, rememberFolder, rememberSource, saveMode, scanCache, setScanCache, type BrowseMode, type Doc, type Listing } from "./allfiles";
import { ConfirmDelete, type How } from "./ConfirmDelete";
import { formatSize } from "./format";
import { giveFiles } from "./handoff";
import { extOf } from "./looks";
import { Icon } from "./icons";
import { FileIcon } from "./FileIcon";

// "Browse this phone": a separate screen (Android app only) to find and open documents without the file manager.
const join = (dir: string, name: string) => dir.replace(/\/$/, "") + "/" + name;
const parentOf = (p: string) => p.slice(0, p.lastIndexOf("/")) || "/";
const when = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export default function Browse() {
  useEffect(() => markFromBrowse(false), []);
  const [granted, setGranted] = useState<boolean | null>(null);
  const [list, setList] = useState<Listing | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [query, setQuery] = useState("");
  const [type, setType] = useState("All"); // the type tab in "All documents"
  const [mode, setMode] = useState<BrowseMode>(loadMode); // "docs" = one list of every document, "folders" = folder by folder
  const [docs, setDocs] = useState<Doc[] | null>(scanCache?.files ?? null);
  const [truncated, setTruncated] = useState(scanCache?.truncated ?? false);
  // Select mode: tick files, then delete them. Nothing is deleted without the confirm dialog.
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [doomed, setDoomed] = useState<{ path: string; name: string; size: number }[] | null>(null);
  const [note, setNote] = useState("");
  const [deleting, setDeleting] = useState(false);
  const stopSelecting = () => { setSelecting(false); setSel(new Set()); };
  const toggle = (path: string) => setSel((s) => { const n = new Set(s); if (n.has(path)) n.delete(path); else n.add(path); return n; });
  const pick = (m: BrowseMode) => { setMode(m); saveMode(m); setQuery(""); stopSelecting(); };

  const check = useCallback(() => allFiles.status().then((s) => setGranted(s.granted)).catch(() => setGranted(false)), []);
  useEffect(() => {
    void check();
    const on = () => document.visibilityState === "visible" && void check(); // back from Android's settings screen
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [check]);

  const open = useCallback((path?: string) => {
    setError(""); setQuery("");
    allFiles.list({ path }).then((l) => { rememberFolder(l.path); setList(l); }).catch((e: Error) => setError(e.message || "This folder could not be opened."));
  }, []);
  useEffect(() => { if (granted && mode === "folders") open(lastFolder); }, [granted, mode, open]);

  const scan = useCallback(() => {
    setError(""); setDocs(null);
    allFiles.scan({ exts: DOC_EXTS }).then((r) => { setScanCache(r); setDocs(r.files); setTruncated(r.truncated); }).catch((e: Error) => { setDocs([]); setError(e.message || "Documents could not be listed."); });
  }, []);
  useEffect(() => { if (granted && mode === "docs" && !scanCache) scan(); }, [granted, mode, scan]);

  const openFile = async (path: string, e: { name: string; mtime: number }) => {
    setBusy(e.name); setError("");
    try {
      const { data } = await allFiles.read({ path });
      const file = new File([base64ToBytes(data) as Uint8Array<ArrayBuffer>], e.name, { lastModified: e.mtime });
      rememberSource(file, path); // so a tool can offer "delete the original after saving"
      giveFiles([file]);
      markFromBrowse(true);
      location.hash = "#/open";
    } catch (err) {
      setError((err as Error).message || "This file could not be opened.");
    } finally {
      setBusy("");
    }
  };

  const doDelete = async (how: How) => {
    if (!doomed) return;
    const paths = doomed.map((d) => d.path);
    setDoomed(null);
    setDeleting(true);
    try {
      const r = await (how === "trash" ? allFiles.trash({ paths }) : allFiles.remove({ paths }));
      const gone = new Set(r.done);
      if (scanCache) setScanCache({ ...scanCache, files: scanCache.files.filter((d) => !gone.has(d.path)) });
      setDocs((d) => (d ? d.filter((x) => !gone.has(x.path)) : d));
      setList((l) => (l ? { ...l, entries: l.entries.filter((e) => !gone.has(join(l.path, e.name))) } : l));
      setNote(deleteSummary(how === "trash" ? "Moved to the Trash:" : "Deleted for good:", r));
      stopSelecting();
    } catch (e) {
      setNote((e as Error).message || "The files could not be deleted.");
    } finally {
      setDeleting(false);
    }
  };
  const ask = (items: { path: string; name: string; size: number }[]) => { setNote(""); if (items.length) setDoomed(items); };

  const rows = useMemo(() => {
    if (!list) return [];
    const q = query.trim().toLowerCase();
    return list.entries
      .filter((e) => (!q || e.name.toLowerCase().includes(q)) && (e.dir || DOC_EXTS.includes(extOf(e.name))))
      .sort((a, b) => (a.dir !== b.dir ? (a.dir ? -1 : 1) : a.dir ? a.name.localeCompare(b.name) : b.mtime - a.mtime));
  }, [list, query]);

  // Type tabs that have at least one document, with how many.
  const tabs = useMemo(() => DOC_TYPES.map((t) => ({ ...t, n: (docs ?? []).filter((d) => t.exts.includes(extOf(d.name))).length })).filter((t) => t.n > 0), [docs]);
  const docRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const exts = tabs.find((t) => t.label === type)?.exts; // a tab that emptied out falls back to All
    return (docs ?? []).filter((d) => (!q || d.name.toLowerCase().includes(q)) && (!exts || exts.includes(extOf(d.name)))).sort((a, b) => b.mtime - a.mtime);
  }, [docs, query, type, tabs]);

  if (!canBrowse) return <main><p className="empty">Browsing files is only in the Android app. Here, use Choose file or drop a file.</p></main>;
  if (granted === null) return <main><p className="muted">Loading…</p></main>;

  if (!granted) {
    return (
      <main>
        <p className="display">Browse this phone.</p>
        <p className="sub">Find a document right here, without going to the file manager.</p>
        <ul className="promises">
          <li>Android will ask you once to allow <strong>All files access</strong> for Free Ground.</li>
          <li>The app lists and reads files you tap. It only deletes a file when you pick it and confirm, and by default it goes to a Trash you can restore from.</li>
          <li>Free Ground has no internet permission, so nothing can leave this phone.</li>
        </ul>
        <button className="btn primary" onClick={() => void allFiles.request()}>Allow access</button>
        <p className="muted">You can still open a single file with Choose file if you would rather not allow this.</p>
      </main>
    );
  }

  const switcher = (
    <div className="row browse-nav" role="group" aria-label="How to list documents">
      <button className={"btn" + (mode === "docs" ? " primary" : "")} aria-pressed={mode === "docs"} onClick={() => pick("docs")}>All documents</button>
      <button className={"btn" + (mode === "folders" ? " primary" : "")} aria-pressed={mode === "folders"} onClick={() => pick("folders")}>By folder</button>
    </div>
  );
  const dialogs = (
    <>
      {note && <p className="notice narrow" role="status" aria-live="polite">{note}</p>}
      {deleting && <p className="muted" aria-live="polite">Working…</p>}
      {doomed && <ConfirmDelete items={doomed} onCancel={() => setDoomed(null)} onConfirm={(h) => void doDelete(h)} />}
    </>
  );
  const selectBar = (items: { path: string; name: string; size: number }[]) => {
    const chosen = items.filter((i) => sel.has(i.path));
    return !selecting ? (
      <div className="row sel-bar">
        <button className="btn" onClick={() => { setSelecting(true); setNote(""); }} disabled={items.length === 0}>Select</button>
        <a className="btn" href="#/trash"><Icon name="trash" size={16} /> Trash</a>
      </div>
    ) : (
      <div className="row sel-bar" role="group" aria-label="Choose files to delete">
        <span className="sel-n" aria-live="polite"><strong>{chosen.length}</strong> selected</span>
        <button className="btn" onClick={() => setSel(new Set(items.map((i) => i.path)))}>Select all ({items.length})</button>
        <button className="btn" disabled={!chosen.length} onClick={() => setSel(new Set())}>Clear</button>
        <button className="btn danger" disabled={!chosen.length || deleting} onClick={() => ask(chosen)}>Delete…</button>
        <button className="btn ghost" onClick={stopSelecting}>Done</button>
      </div>
    );
  };
  const rowBody = (path: string, name: string, size: number, mtime: number, sub?: string) => (
    <>
      {selecting && <input type="checkbox" className="sel-box" checked={sel.has(path)} readOnly tabIndex={-1} aria-hidden="true" />}
      <span className="browse-ic"><FileIcon name={name} size={30} /></span>
      <span className="browse-name">{name}<span className="muted browse-sub browse-sub2">{formatSize(size)} · {when(mtime)}</span>{sub && <span className="muted browse-sub">{sub}</span>}</span>
      <span className="muted browse-meta">{busy === name ? "Opening…" : `${formatSize(size)} · ${when(mtime)}`}</span>
    </>
  );
  const delBtn = (path: string, name: string, size: number) => !selecting && (
    <button className="icon browse-del" aria-label={`Delete ${name}`} disabled={busy !== "" || deleting} onClick={() => ask([{ path, name, size }])}><Icon name="trash" size={18} /></button>
  );
  const folderOf = (p: string) => parentOf(p).replace(/^\/storage\/emulated\/0/, "Phone storage");

  if (mode === "docs") {
    return (
      <main>
        <p className="display">Browse this phone.</p>
        {switcher}
        <input className="text" type="search" placeholder="Search documents" aria-label="Search documents" value={query} onChange={(e) => setQuery(e.target.value)} />
        {error && <p className="notice narrow" role="alert">{error}</p>}
        {docs && docs.length > 0 && (
          <div className="chips browse-types" role="group" aria-label="Show only one type">
            <button className="chip" aria-pressed={type === "All" || !tabs.some((t) => t.label === type)} onClick={() => setType("All")}>All <span className="chip-n">{docs.length}</span></button>
            {tabs.map((t) => <button key={t.label} className="chip" aria-pressed={type === t.label} onClick={() => setType(t.label)}>{t.label} <span className="chip-n">{t.n}</span></button>)}
          </div>
        )}
        {docs === null && <p className="muted" aria-live="polite">Finding your documents…</p>}
        {docs && selectBar(docRows)}
        {dialogs}
        <ul className="browse-list">
          {docRows.map((d) => (
            <li key={d.path}>
              <button className="browse-row browse-doc" aria-pressed={selecting ? sel.has(d.path) : undefined} disabled={busy !== ""} onClick={() => (selecting ? toggle(d.path) : void openFile(d.path, d))}>
                {rowBody(d.path, d.name, d.size, d.mtime, folderOf(d.path))}
              </button>
              {delBtn(d.path, d.name, d.size)}
            </li>
          ))}
        </ul>
        {docs && docRows.length === 0 && !error && <p className="empty">{query ? "Nothing matches." : "No documents found."}</p>}
        {truncated && <p className="muted">Showing the newest documents only. Use search or By folder to find others.</p>}
        {docs && <button className="btn" onClick={scan}>Refresh</button>}
      </main>
    );
  }

  return (
    <main>
      <p className="display">Browse this phone.</p>
      {switcher}
      <p className="muted" aria-live="polite">{list ? list.path.replace(/^\/storage\/emulated\/0/, "Phone storage") : "Loading…"}</p>
      <div className="row browse-nav">
        <button className="btn" onClick={() => list && open(parentOf(list.path))} disabled={!list || list.atRoot}>← Up</button>
        <button className="btn" onClick={() => open()} disabled={!list || list.atRoot}>Storage</button>
        <button className="btn" onClick={() => open("/storage/emulated/0/Download")}>Downloads</button>
        <button className="btn" onClick={() => open("/storage/emulated/0/Documents")}>Documents</button>
      </div>
      <input className="text" type="search" placeholder="Search in this folder" aria-label="Search in this folder" value={query} onChange={(e) => setQuery(e.target.value)} />
      {error && <p className="notice narrow" role="alert">{error}</p>}
      {list && !list.readable && <p className="notice narrow">Android keeps this folder closed to all apps.</p>}
      {list && selectBar(rows.filter((e) => !e.dir).map((e) => ({ path: join(list.path, e.name), name: e.name, size: e.size })))}
      {dialogs}
      <ul className="browse-list">
        {rows.map((e) => {
          const path = list ? join(list.path, e.name) : e.name;
          return (
            <li key={e.name}>
              <button className="browse-row" aria-pressed={selecting && !e.dir ? sel.has(path) : undefined} disabled={busy !== ""} onClick={() => (e.dir ? open(path) : selecting ? toggle(path) : void openFile(path, e))}>
                {e.dir ? (
                  <>
                    <span className="browse-ic"><Icon name="folder" /></span>
                    <span className="browse-name">{e.name}</span>
                  </>
                ) : rowBody(path, e.name, e.size, e.mtime)}
              </button>
              {!e.dir && delBtn(path, e.name, e.size)}
            </li>
          );
        })}
      </ul>
      {list && list.readable && rows.length === 0 && <p className="empty">{query ? "Nothing matches." : "No documents here."}</p>}
    </main>
  );
}

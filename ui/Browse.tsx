import { useCallback, useEffect, useMemo, useState } from "react";
import { allFiles, base64ToBytes, canBrowse, DOC_EXTS, DOC_TYPES, lastFolder, loadMode, markFromBrowse, rememberFolder, saveMode, scanCache, setScanCache, type BrowseMode, type Doc, type Listing } from "./allfiles";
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
  const pick = (m: BrowseMode) => { setMode(m); saveMode(m); setQuery(""); };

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
      giveFiles([new File([base64ToBytes(data) as Uint8Array<ArrayBuffer>], e.name, { lastModified: e.mtime })]);
      markFromBrowse(true);
      location.hash = "#/open";
    } catch (err) {
      setError((err as Error).message || "This file could not be opened.");
    } finally {
      setBusy("");
    }
  };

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
          <li>The app only lists and reads files you tap. It never changes or deletes anything.</li>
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
        <ul className="browse-list">
          {docRows.map((d) => (
            <li key={d.path}>
              <button className="browse-row browse-doc" disabled={busy !== ""} onClick={() => void openFile(d.path, d)}>
                <span className="browse-ic"><FileIcon name={d.name} size={30} /></span>
                <span className="browse-name">{d.name}<span className="muted browse-sub">{folderOf(d.path)}</span></span>
                <span className="muted browse-meta">{busy === d.name ? "Opening…" : `${formatSize(d.size)} · ${when(d.mtime)}`}</span>
              </button>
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
      <ul className="browse-list">
        {rows.map((e) => (
          <li key={e.name}>
            <button className="browse-row" disabled={busy !== ""} onClick={() => (e.dir ? open(join(list!.path, e.name)) : void openFile(join(list!.path, e.name), e))}>
              <span className="browse-ic">{e.dir ? <Icon name="folder" /> : <FileIcon name={e.name} size={30} />}</span>
              <span className="browse-name">{e.name}</span>
              <span className="muted browse-meta">{busy === e.name ? "Opening…" : e.dir ? "" : `${formatSize(e.size)} · ${when(e.mtime)}`}</span>
            </button>
          </li>
        ))}
      </ul>
      {list && list.readable && rows.length === 0 && <p className="empty">{query ? "Nothing matches." : "No documents here."}</p>}
    </main>
  );
}

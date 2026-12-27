import { unzipSync } from "fflate";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { tools } from "../../core/registry";
import { outputName } from "../../core/naming";
import { DropZone } from "../DropZone";
import { EARLY_NOTICE } from "../Home";
import { formatSize } from "../format";
import { giveFiles, useHandedFiles } from "../handoff";
import { extOf, toolIcon, toolsFor } from "../looks";
import { loadNaming } from "../prefs";
import { canReplaceInPlace, saveFile } from "../save";
import { EpubView, PptxView } from "./books";
import { Markdown } from "./markdown";
import { BETA_KINDS, EDITABLE, KIND_LABEL, kindOf, VIEW_EXTS, type Kind } from "./kinds";
import { decodeText, encodeText, guessDelimiter, parseCsv, quietHtml } from "./text";
import { jsonNode, Tree, xmlNode, type TreeNode } from "./tree";
import { Icon } from "../icons";
import { FileIcon } from "../FileIcon";
import { canBrowse, sourceOf } from "../allfiles";
import { canGoBack, goBack, keepFiles, okToLeave, replaceHash, useBackCloses, useKeepFiles, useLeaveGuard } from "../nav";
import { BackLink } from "../BackLink";
import { useDeleter } from "../useDeleter";

type Parsed = { tree: TreeNode } | { error: string };

// The universal viewer: any common file, read on this device. Nothing is uploaded; pictures, audio and video play from
// a temporary local address; web pages run in a sandbox that blocks scripts and every outside connection.

const MAX_TEXT_LINES = 5000;
const MAX_ROWS = 2000;
const OfficeView = lazy(() => import("./office"));
const MAX_TREE_BYTES = 20_000_000;
const MIME: Partial<Record<Kind, string>> = { text: "text/plain", markdown: "text/markdown", json: "application/json", csv: "text/csv", code: "text/plain" };
const TEXTY: Kind[] = ["text", "markdown", "csv", "json", "xml", "html", "code"];

/** A temporary local address for pictures, audio and video. Released when the screen closes. */
function useObjectUrl(data: Uint8Array, file: File): string {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([data as Uint8Array<ArrayBuffer>], { type: file.type }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [data, file]);
  return url;
}

function Lines({ text, numbers }: { text: string; numbers: boolean }) {
  const lines = useMemo(() => text.split("\n"), [text]);
  const shown = lines.slice(0, MAX_TEXT_LINES);
  return (
    <>
      <pre className={`fv-pre${numbers ? " fv-num" : ""}`} tabIndex={0}>
        {numbers ? shown.map((l, i) => <span key={i} className="fv-line">{l || " "}</span>) : shown.join("\n")}
      </pre>
      {lines.length > shown.length && <p className="notice" role="note">Showing the first {shown.length.toLocaleString()} of {lines.length.toLocaleString()} lines.</p>}
    </>
  );
}

function Table({ rows, total }: { rows: string[][]; total?: number }) {
  const shown = rows.slice(0, MAX_ROWS);
  const cols = Math.max(0, ...shown.map((r) => r.length));
  return (
    <>
      <div className="fv-table" tabIndex={0}>
        <table>
          <tbody>
            {shown.map((r, i) => (
              <tr key={i}>
                <th scope="row" className="fv-rn">{i + 1}</th>
                {Array.from({ length: cols }, (_, j) => (i === 0 ? <th key={j} scope="col">{r[j] ?? ""}</th> : <td key={j}>{r[j] ?? ""}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(total ?? rows.length) > shown.length && <p className="notice" role="note">Showing the first {shown.length.toLocaleString()} of {(total ?? rows.length).toLocaleString()} rows.</p>}
    </>
  );
}

function ZipView({ file, data }: { file: File; data: Uint8Array }) {
  const [err, setErr] = useState("");
  const list = useMemo(() => {
    const out: { name: string; size: number }[] = [];
    try {
      unzipSync(data, { filter: (f) => { out.push({ name: f.name, size: f.originalSize }); return false; } }); // list only, nothing unpacked
    } catch {
      return null;
    }
    return out;
  }, [data]);
  if (!list) return <p className="error" role="alert">This ZIP could not be read. It may be damaged or password-protected.</p>;
  const extract = async (name: string) => {
    setErr("");
    try {
      const got = unzipSync(data, { filter: (f) => f.name === name });
      const bytes = got[name];
      if (!bytes) throw new Error("missing");
      await saveFile(name.split("/").pop() || "file", bytes, "application/octet-stream", false);
    } catch {
      setErr(`"${name}" could not be unpacked. It may be damaged or password-protected.`);
    }
  };
  const files = list.filter((e) => !e.name.endsWith("/"));
  return (
    <>
      <p className="muted">{files.length.toLocaleString()} files, {formatSize(files.reduce((s, e) => s + e.size, 0))} unpacked, inside {file.name}. Files are unpacked one at a time, only when you press Save.</p>
      <ul className="fv-zip">
        {files.slice(0, 5000).map((e) => (
          <li key={e.name}>
            <span className="fv-zname">{e.name}</span>
            <span className="muted">{formatSize(e.size)}</span>
            <button className="btn" disabled={e.size > 500_000_000} onClick={() => extract(e.name)}>Save</button>
          </li>
        ))}
      </ul>
      {files.length > 5000 && <p className="notice" role="note">Showing the first 5,000 files.</p>}
      {err && <p className="error" role="alert">{err}</p>}
    </>
  );
}

function Body({ kind, file, data, text }: { kind: Kind; file: File; data: Uint8Array; text: string }) {
  const url = useObjectUrl(data, file);
  const [raw, setRaw] = useState(false);
  const big = data.length > MAX_TREE_BYTES;

  const json = useMemo<Parsed | null>(() => {
    if (kind !== "json" || big) return null;
    try { return { tree: jsonNode(file.name, JSON.parse(text)) }; } catch (e) { return { error: e instanceof Error ? e.message : "not valid JSON" }; }
  }, [kind, text, big, file.name]);
  const xml = useMemo<Parsed | null>(() => {
    if (kind !== "xml" || big) return null;
    const doc = new DOMParser().parseFromString(text, "application/xml");
    const bad = doc.querySelector("parsererror");
    return bad ? { error: "This XML is not valid." } : { tree: xmlNode(doc.documentElement) };
  }, [kind, text, big]);
  const rows = useMemo(() => (kind === "csv" ? parseCsv(text, guessDelimiter(text, file.name)) : []), [kind, text, file.name]);

  const toggle = (label: string): ReactNode => <button className="btn" onClick={() => setRaw(!raw)}>{raw ? `Show ${label}` : "Show text"}</button>;

  switch (kind) {
    case "image": return url ? <img className="fv-img" src={url} alt={file.name} /> : null;
    case "audio": return url ? <audio className="fv-media" controls src={url} /> : null;
    case "video": return url ? <video className="fv-media" controls src={url} /> : null;
    case "markdown": return <Markdown text={text} />;
    case "csv": return <Table rows={rows} />;
    case "html":
      return (
        <>
          <p className="notice" role="note">Shown safely: scripts are off and nothing is loaded from the internet, so links do nothing, outside pictures and styles will not appear, and the page may look plainer than usual.</p>
          {toggle("page")}
          {raw ? <Lines text={text} numbers /> : <iframe className="fv-frame" title={file.name} sandbox="" srcDoc={quietHtml(text)} />}
        </>
      );
    case "json":
    case "xml": {
      const r = kind === "json" ? json : xml;
      if (!r) return <><p className="notice" role="note">This file is too big for the tree view. Showing the text.</p><Lines text={text} numbers /></>;
      return (
        <>
          {"error" in r && <p className="error" role="alert">{r.error}</p>}
          {"tree" in r && toggle("tree")}
          {"tree" in r && !raw ? <Tree root={r.tree} /> : <Lines text={text} numbers />}
        </>
      );
    }
    case "code": return <Lines text={text} numbers />;
    case "text": return <Lines text={text} numbers={false} />;
    case "zip": return <ZipView file={file} data={data} />;
    case "epub": return <EpubView data={data} />;
    case "pptx": return <PptxView data={data} />;
    case "docx":
    case "xlsx":
      return <Suspense fallback={<p className="muted">Loading…</p>}><OfficeView kind={kind} file={file} data={data} /></Suspense>;
    default: return <p className="empty">Free Ground cannot open {extOf(file.name) ? `${extOf(file.name)} files` : "this kind of file"} yet. Nothing was uploaded.</p>;
  }
}

/** The leave question as an element, so it is only set while the text editor is open. */
function LeaveGuard({ isDirty }: { isDirty: () => boolean }) { useLeaveGuard(isDirty); return null; }

export default function FileView() {
  const handed = useHandedFiles((all) => all[0] ?? null);
  const cameFrom = useRef(handed !== null); // opened from another screen: Back returns there
  const [file, setFile] = useState<File | null>(handed);
  const [data, setData] = useState<Uint8Array | null>(null);
  const [kind, setKind] = useState<Kind>("unknown");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!file) return;
    let dead = false;
    setData(null); setEditing(false); setMsg(""); setError("");
    file.arrayBuffer().then((buf) => {
      if (dead) return;
      const d = new Uint8Array(buf);
      const k = kindOf(file.name, d.subarray(0, 8192));
      if (k === "pdf") { giveFiles([file]); replaceHash("#/view"); return; } // PDFs have their own reader
      setData(d);
      setKind(k);
    }).catch(() => !dead && setError("This file could not be read."));
    return () => { dead = true; };
  }, [file]);

  const text = useMemo(() => (data && TEXTY.includes(kind) ? decodeText(data) : ""), [data, kind]);
  const editable = EDITABLE.includes(kind) && data !== null && data.length <= 5_000_000;
  const related = file ? toolsFor([file], tools) : [];

  const source = canBrowse && file ? sourceOf(file) : undefined;
  const deleter = useDeleter({ onGone: () => { keepFiles([]); goBack("#/browse"); } });
  useKeepFiles(file ? [file] : []);
  const savedDraft = useRef(""); // the text as last saved
  // Word and Excel files look after their own changes (office.tsx); this is for plain text.
  const TextGuard = editing ? <LeaveGuard isDirty={() => draft !== savedDraft.current} /> : null;
  const doneEditing = () => { if (okToLeave()) setEditing(false); };
  useBackCloses(editing, doneEditing);
  const close = () => { if (cameFrom.current && canGoBack()) return goBack(); if (!okToLeave()) return; setFile(null); setData(null); setError(""); setEditing(false); };

  const save = async () => {
    if (!file || !data) return;
    setMsg("");
    try {
      const prefs = loadNaming();
      const replace = prefs.mode === "replace" && canReplaceInPlace();
      const name = outputName(file.name, file.name, replace ? prefs : { ...prefs, mode: prefs.mode === "replace" ? "suffix" : prefs.mode });
      const how = await saveFile(name, encodeText(draft, data), MIME[kind] ?? "text/plain", replace);
      if (how !== "cancelled") savedDraft.current = draft;
      setMsg(how === "cancelled" ? "Not saved." : how === "picked" ? `Saved as ${name}.` : `Saved as a new file named ${name} (check your Downloads folder).`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not save.");
    }
  };

  if (!file) {
    return (
      <main className="narrow">
        <BackLink />
        <div className="tool-head"><span className="ticon" aria-hidden="true"><Icon name="read" /></span><h1>Open & read a file</h1></div>
        <p className="lead">PDF, text, Markdown, tables (CSV), JSON, XML, web pages, code, pictures, audio, video and ZIP. The file stays on this device.</p>
        <DropZone accept={VIEW_EXTS} multiple={false} onFiles={(f) => f[0] && setFile(f[0])} />
        {error && <p className="error" role="alert">{error}</p>}
      </main>
    );
  }

  const jsonDraftError = editing && kind === "json" ? (() => { try { JSON.parse(draft); return ""; } catch (e) { return e instanceof Error ? e.message : "not valid JSON"; } })() : "";

  return (
    <main className="fv">
      {deleter.ui}
      {TextGuard}
      <button className="back linklike" onClick={close}>← {cameFrom.current && canGoBack() ? "Back" : "Open another file"}</button>
      <div className="fv-head">
        <FileIcon name={file.name} size={34} />
        <h1 className="fv-name">{file.name}</h1>
        <span className="tag">{KIND_LABEL[kind]}</span>
        {BETA_KINDS.includes(kind) && <span className="tag tag-beta" title={EARLY_NOTICE}>beta<span className="sr-only">: {EARLY_NOTICE}</span></span>}
        <span className="muted">{formatSize(file.size)}</span>
        {source && <button className="btn fv-del" onClick={() => deleter.request([{ path: source, name: file.name, size: file.size }])} disabled={deleter.busy}><Icon name="trash" size={16} /> Delete</button>}
        {editable && !editing && <button className="btn" onClick={() => { setDraft(text); savedDraft.current = text; setEditing(true); setMsg(""); }}>Edit</button>}
        {editing && <button className="btn primary" onClick={save}>Save</button>}
        {editing && <button className="btn" onClick={doneEditing}>Done editing</button>}
        {editing && kind === "json" && !jsonDraftError && <button className="btn" onClick={() => setDraft(JSON.stringify(JSON.parse(draft), null, 2))}>Tidy</button>}
      </div>
      {msg && <p aria-live="polite" className="saved">{msg}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {!data && !error && <p className="muted" aria-live="polite">Opening…</p>}
      {data && data.length === 0 && <p className="empty">This file is empty.</p>}

      {data && editing && (
        <div className="fv-edit">
          <textarea className="fv-text" aria-label={`Edit ${file.name}`} spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} />
          {kind === "json" && (jsonDraftError ? <p className="error" role="alert">Not valid JSON yet: {jsonDraftError}</p> : <p className="saved">Valid JSON</p>)}
          {kind === "markdown" && <div className="fv-preview"><h2>Preview</h2><Markdown text={draft} /></div>}
          <p className="muted">Saving makes a file with your changes. The original is only replaced if you chose that in Settings.</p>
        </div>
      )}
      {data && data.length > 0 && !editing && <Body kind={kind} file={file} data={data} text={text} />}

      {related.length > 0 && (
        <section aria-label="Tools for this file">
          <h2>Tools for this file</h2>
          <div className="rows">
            {related.map((t) => (
              <a key={t.id} className="rowlink" href={`#/tool/${encodeURIComponent(t.id)}`} onClick={() => giveFiles([file])}>
                <span className="ticon" aria-hidden="true"><Icon name={toolIcon(t)} /></span>
                <span><span className="card-title">{t.name}</span><span className="card-desc">{t.description}</span></span>
                <span className="chev" aria-hidden="true">›</span>
              </a>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

import { unzipSync } from "fflate";
import { useEffect, useMemo, useState, type ReactNode } from "react";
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
import { Docx } from "./docx";
import { Markdown } from "./markdown";
import { EDITABLE, KIND_LABEL, kindOf, VIEW_EXTS, type Kind } from "./kinds";
import { decodeText, guessDelimiter, parseCsv } from "./text";
import { jsonNode, Tree, xmlNode, type TreeNode } from "./tree";

type Sheet = { sheet: string; data: (string | number | boolean | Date | null)[][] };
type Office = { html: string } | { sheets: Sheet[] } | { error: string } | null;

/** Read a Word or Excel file in the background (ui/viewer/office.worker.ts). */
function useOffice(kind: Kind, data: Uint8Array): Office {
  const [out, setOut] = useState<Office>(null);
  useEffect(() => {
    if (kind !== "docx" && kind !== "xlsx") return;
    setOut(null);
    const w = new Worker(new URL("./office.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e) => { if (e.data?.fg === 1) setOut(e.data.error ? { error: e.data.error } : e.data); };
    w.onerror = () => setOut({ error: "unreadable" });
    w.postMessage({ kind, data: data.slice() });
    return () => w.terminate();
  }, [kind, data]);
  return out;
}

const cellText = (v: Sheet["data"][number][number]): string =>
  v === null ? "" : v instanceof Date ? (v.getUTCHours() + v.getUTCMinutes() + v.getUTCSeconds() === 0 ? v.toISOString().slice(0, 10) : v.toISOString().slice(0, 16).replace("T", " ")) : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v);

function Sheets({ sheets }: { sheets: Sheet[] }) {
  const [i, setI] = useState(0);
  const cur = sheets[Math.min(i, sheets.length - 1)];
  const rows = useMemo(() => (cur ? cur.data.slice(0, MAX_ROWS).map((r) => r.map(cellText)) : []), [cur]);
  if (!cur) return <p className="empty">This workbook has no sheets.</p>;
  return (
    <>
      {sheets.length > 1 && (
        <div className="fv-tabs" aria-label="Sheets">
          {sheets.map((s, j) => <button key={j} className="chip" aria-pressed={j === i} onClick={() => setI(j)}>{s.sheet}</button>)}
        </div>
      )}
      <p className="muted">Values as last saved by Excel. Formulas, charts and styles are not shown.</p>
      <Table rows={rows} total={cur.data.length} />
    </>
  );
}

type Parsed = { tree: TreeNode } | { error: string };

// The universal viewer: any common file, read on this device. Nothing is uploaded; pictures, audio and video play from
// a temporary local address; web pages run in a sandbox that blocks scripts and every outside connection.

const MAX_TEXT_LINES = 5000;
const MAX_ROWS = 2000;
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
  const office = useOffice(kind, data);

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
          <p className="notice" role="note">Shown safely: scripts are off and nothing is loaded from the internet, so outside pictures and styles will not appear, and the page may look plainer than usual.</p>
          {toggle("page")}
          {raw ? <Lines text={text} numbers /> : <iframe className="fv-frame" title={file.name} sandbox="" srcDoc={text} />}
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
      if (!office) return <p className="muted" aria-live="polite">Reading the {KIND_LABEL[kind].toLowerCase()}…</p>;
      if ("error" in office) return <p className="error" role="alert">This {KIND_LABEL[kind].toLowerCase()} could not be read. It may be damaged, password-protected, or an older format.</p>;
      return "html" in office
        ? <><p className="notice" role="note">Approximate view: the layout, fonts and page breaks may differ from Word. Only the content is shown.</p><Docx html={office.html} /></>
        : <Sheets sheets={office.sheets} />;
    default: return <p className="empty">Free Ground cannot open {extOf(file.name) ? `${extOf(file.name)} files` : "this kind of file"} yet. Nothing was uploaded.</p>;
  }
}

export default function FileView() {
  const handed = useHandedFiles((all) => all[0] ?? null);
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
      if (k === "pdf") { giveFiles([file]); location.hash = "#/view"; return; } // PDFs have their own reader
      setData(d);
      setKind(k);
    }).catch(() => !dead && setError("This file could not be read."));
    return () => { dead = true; };
  }, [file]);

  const text = useMemo(() => (data && TEXTY.includes(kind) ? decodeText(data) : ""), [data, kind]);
  const editable = EDITABLE.includes(kind) && data !== null && data.length <= 5_000_000;
  const related = file ? toolsFor([file], tools) : [];

  const close = () => { setFile(null); setData(null); setError(""); setEditing(false); };

  const save = async () => {
    if (!file) return;
    setMsg("");
    try {
      const prefs = loadNaming();
      const replace = prefs.mode === "replace" && canReplaceInPlace();
      const name = outputName(file.name, file.name, replace ? prefs : { ...prefs, mode: prefs.mode === "replace" ? "suffix" : prefs.mode });
      const how = await saveFile(name, new TextEncoder().encode(draft), MIME[kind] ?? "text/plain", replace);
      setMsg(how === "cancelled" ? "Not saved." : how === "picked" ? `Saved as ${name}.` : `Saved as a new file named ${name} (check your Downloads folder).`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not save.");
    }
  };

  if (!file) {
    return (
      <main className="narrow">
        <a href="#/" className="back">← All tools</a>
        <div className="tool-head"><span className="ticon" aria-hidden="true">▤</span><h1>Open & read a file</h1></div>
        <p className="lead">PDF, text, Markdown, tables (CSV), JSON, XML, web pages, code, pictures, audio, video and ZIP. The file stays on this device.</p>
        <p className="notice" role="note"><span className="tag tag-beta">beta</span> {EARLY_NOTICE}</p>
        <DropZone accept={VIEW_EXTS} multiple={false} onFiles={(f) => f[0] && setFile(f[0])} />
        {error && <p className="error" role="alert">{error}</p>}
      </main>
    );
  }

  const jsonDraftError = editing && kind === "json" ? (() => { try { JSON.parse(draft); return ""; } catch (e) { return e instanceof Error ? e.message : "not valid JSON"; } })() : "";

  return (
    <main className="fv">
      <button className="back linklike" onClick={close}>← Open another file</button>
      <div className="fv-head">
        <h1 className="fv-name">{file.name}</h1>
        <span className="tag">{KIND_LABEL[kind]}</span>
        <span className="muted">{formatSize(file.size)}</span>
        {editable && !editing && <button className="btn" onClick={() => { setDraft(text); setEditing(true); setMsg(""); }}>Edit</button>}
        {editing && <button className="btn primary" onClick={save}>Save</button>}
        {editing && <button className="btn" onClick={() => setEditing(false)}>Done editing</button>}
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
                <span className="ticon" aria-hidden="true">{toolIcon(t)}</span>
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

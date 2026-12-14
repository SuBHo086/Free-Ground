import { useCallback, useRef, useState } from "react";
import type { FileOutput, ToolMeta } from "../core/types";
import { outputName, type NamingMode, type NamingPrefs } from "../core/naming";
import { CancelledError, runTool, type RunHandle } from "../core/run";
import { DropZone } from "./DropZone";
import { svgToPng } from "./svg";
import { EARLY_NOTICE } from "./Home";
import { useHandedFiles } from "./handoff";
import { extOf, toolIcon } from "./looks";
import { formatSize } from "./format";
import { loadNaming, saveNaming } from "./prefs";
import { canReplaceInPlace, saveFile } from "./save";

export function ToolPage({ tool }: { tool: ToolMeta }) {
  // Files handed over from the home screen or the reader (only the ones this tool accepts).
  const handed = useHandedFiles((all) => {
    const ok = all.filter((f) => tool.accept.includes(extOf(f.name)));
    return tool.multiple ? ok : ok.slice(0, 1);
  });
  const [files, setFiles] = useState<File[]>(handed);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<FileOutput[] | null>(null);
  const [error, setError] = useState("");
  const [saveMsg, setSaveMsg] = useState("");
  const [naming, setNaming] = useState<NamingPrefs>(loadNaming);
  const [opts, setOpts] = useState<Record<string, string>>(() => Object.fromEntries((tool.options ?? []).map((o) => [o.id, o.default])));
  const handle = useRef<RunHandle | null>(null);

  const replaceOk = canReplaceInPlace();
  // A remembered "replace" choice quietly falls back to suffix where the browser cannot do it.
  const effective: NamingPrefs = naming.mode === "replace" && !replaceOk ? { ...naming, mode: "suffix" } : naming;

  const onFiles = useCallback(
    (picked: File[]) => {
      const ok = picked.filter((f) => tool.accept.some((ext) => f.name.toLowerCase().endsWith(ext)));
      const skipped = picked.length - ok.length;
      setError(skipped ? `${skipped} file(s) skipped. This tool accepts ${tool.accept.join(", ")} only.` : "");
      if (!ok.length) return;
      setResults(null);
      setSaveMsg("");
      setFiles((prev) => (tool.multiple ? [...prev, ...ok] : ok.slice(0, 1)));
    },
    [tool],
  );

  const move = (i: number, d: number) =>
    setFiles((f) => {
      const n = [...f];
      [n[i], n[i + d]] = [n[i + d]!, n[i]!];
      return n;
    });

  const run = async () => {
    setError("");
    setSaveMsg("");
    setResults(null);
    setProgress(0);
    setRunning(true);
    try {
      const svgSide = Number(opts.svgsize) || 1000;
      const inputs = await Promise.all(files.map(async (f) => ({
        name: f.name,
        data: extOf(f.name) === ".svg" ? await svgToPng(f, svgSide) : new Uint8Array(await f.arrayBuffer()),
      })));
      handle.current = runTool(tool.id, inputs, opts, setProgress);
      setResults(await handle.current.promise);
    } catch (e) {
      if (!(e instanceof CancelledError)) setError(e instanceof Error ? e.message : String(e));
    } finally {
      handle.current = null;
      setRunning(false);
    }
  };

  const changeNaming = (p: NamingPrefs) => {
    setNaming(p);
    saveNaming(p);
  };

  // One output per input (e.g. Convert images): each file is named after its own input. The tool's own name already
  // has the new extension and is unique. Otherwise (e.g. Split) every part is named after the one input, numbered.
  const nameOf = (o: FileOutput, i: number) => {
    const total = results?.length ?? 1;
    const perFile = tool.multiple && total > 1 && total === files.length;
    return perFile
      ? outputName(o.name, o.name, effective, i, effective.mode === "custom" ? total : 1)
      : outputName(files[0]!.name, o.name, effective, i, total);
  };

  const save = async () => {
    if (!results) return;
    setError("");
    try {
      for (const [i, o] of results.entries()) {
        const name = nameOf(o, i);
        const how = await saveFile(name, o.data, o.mime, effective.mode === "replace");
        if (how === "cancelled") return setSaveMsg("Not saved.");
        setSaveMsg(how === "picked" ? `Saved as ${name}.` : `Saved as a new file named ${name} (check your Downloads folder).`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const inSize = files.reduce((s, f) => s + f.size, 0);
  const outSize = results?.reduce((s, r) => s + r.data.length, 0) ?? 0;
  const modes: [NamingMode, string, boolean][] = [
    ["suffix", "Keep the original and add a suffix", true],
    ["replace", replaceOk ? "Replace the original" : "Replace the original (needs Chrome, Edge or the desktop app)", replaceOk],
    ["custom", "Choose my own name", true],
  ];

  return (
    <main className="narrow">
      <a href="#/" className="back">← All tools</a>
      <div className="tool-head">
        <span className="ticon" aria-hidden="true">{toolIcon(tool)}</span>
        <h1>{tool.name}</h1>
      </div>
      <p className="lead">{tool.description}</p>
      {tool.status !== "stable" && (
        <p className="notice" role="note"><span className={`tag tag-${tool.status}`}>{tool.status}</span> {EARLY_NOTICE}</p>
      )}

      {!results && (
        <>
          <DropZone accept={tool.accept} multiple={tool.multiple} onFiles={onFiles} />
          {files.length > 0 && (
            <ul className="files">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`}>
                  <span className="fname">{f.name} <span className="muted">({formatSize(f.size)})</span></span>
                  {tool.multiple && (
                    <>
                      <button className="icon" aria-label={`Move ${f.name} up`} disabled={i === 0 || running} onClick={() => move(i, -1)}>↑</button>
                      <button className="icon" aria-label={`Move ${f.name} down`} disabled={i === files.length - 1 || running} onClick={() => move(i, 1)}>↓</button>
                    </>
                  )}
                  <button className="icon" aria-label={`Remove ${f.name}`} disabled={running} onClick={() => setFiles(files.filter((_, j) => j !== i))}>✕</button>
                </li>
              ))}
            </ul>
          )}
          {tool.options && (
            <div className="panel">
          {tool.options.filter((o) => !o.showIf || o.showIf.values.includes(opts[o.showIf.id] ?? "")).map((o) => (
            <label key={o.id} className="opt">
              {o.label}
              {o.type === "select" ? (
                <select className="text" value={opts[o.id]} disabled={running} onChange={(e) => setOpts({ ...opts, [o.id]: e.target.value })}>
                  {o.choices?.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              ) : (
                <input className="text" value={opts[o.id]} placeholder={o.placeholder} disabled={running} onChange={(e) => setOpts({ ...opts, [o.id]: e.target.value })} />
              )}
              {o.hint && <span className="muted">{o.hint}</span>}
            </label>
          ))}
            </div>
          )}
          {running ? (
            <div className="row">
              <progress value={progress} max={1} aria-label="Progress" />
              <button className="btn" onClick={() => handle.current?.cancel()}>Cancel</button>
            </div>
          ) : (
            <button className="btn primary big" disabled={files.length < tool.minFiles} onClick={run}>
              {tool.name}
            </button>
          )}
          {files.length > 0 && files.length < tool.minFiles && (
            <p className="muted">Add at least {tool.minFiles} files.</p>
          )}
        </>
      )}

      {results && (
        <section className="result result-card" aria-label="Result">
          <h2 className="done">Ready to save</h2>
          {results.map((o, i) => (
            <p key={i} className="outname">{nameOf(o, i)}</p>
          ))}
          <p className="muted">Size: {formatSize(inSize)} → {formatSize(outSize)}</p>
          {results.filter((o) => o.note).map((o, i) => <p key={i} className="notice" role="note">{o.note}</p>)}
          <div className="row">
            <button className="btn primary big" onClick={save}>Save{results.length > 1 ? ` ${results.length} files` : ""}</button>
          </div>
          <p aria-live="polite" className="saved">{saveMsg}</p>

          <fieldset>
            <legend>File name</legend>
            {modes.map(([m, label, enabled]) => (
              <label key={m} className="opt">
                <input type="radio" name="naming" checked={effective.mode === m} disabled={!enabled} onChange={() => changeNaming({ ...naming, mode: m })} />
                {label}
              </label>
            ))}
            {effective.mode === "suffix" && (
              <label className="opt">Suffix (you can clear it)
                <input className="text" value={naming.suffix} onChange={(e) => changeNaming({ ...naming, suffix: e.target.value })} />
              </label>
            )}
            {effective.mode === "custom" && (
              <label className="opt">Name (without the extension)
                <input className="text" value={naming.custom} onChange={(e) => changeNaming({ ...naming, custom: e.target.value })} />
              </label>
            )}
          </fieldset>

          <div className="row">
            <button className="btn" onClick={() => { setResults(null); setSaveMsg(""); }}>Back</button>
            <button className="btn" onClick={() => { setResults(null); setFiles([]); setSaveMsg(""); }}>Start over</button>
          </div>
        </section>
      )}

      {error && <p className="error" role="alert">{error}</p>}
    </main>
  );
}

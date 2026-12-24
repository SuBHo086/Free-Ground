import { Fragment, startTransition, useCallback, useEffect, useRef, useState } from "react";
import type { FileOutput, OptionField, ToolMeta } from "../core/types";
import { outputName, type NamingMode, type NamingPrefs } from "../core/naming";
import { CancelledError, runTool, type RunHandle } from "../core/run";
import { DropZone } from "./DropZone";
import { svgToPng } from "./svg";
import { EARLY_NOTICE } from "./Home";
import { useHandedFiles, usePreset } from "./handoff";
import { extOf, toolIcon } from "./looks";
import { formatSize } from "./format";
import { loadNaming, saveNaming } from "./prefs";
import { canReplaceInPlace, NOT_SAVED, saveFiles } from "./save";
import { Icon } from "./icons";
import { FileIcon } from "./FileIcon";
import { ResultPreview } from "./ResultPreview";
import { useDeleter } from "./useDeleter";
import { canBrowse, sourceOf } from "./allfiles";
import { BackLink } from "./BackLink";
import { useKeepFiles } from "./nav";
import { addRecent } from "./recent";
import { doneMessage, doneNotice } from "./resultMessage";
import { notifyIfAway } from "./notify";
import { showError, showOk } from "./toast";
import { createPortal } from "react-dom";
import { dockLabel, setBarForced, useBarForced } from "./dockStore";

/** The first sentence of a description: the one line shown under the tool's name. */
const firstSentence = (d: string) => d.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? d;

/** Each different note once, with how many files it applies to (a batch of 50 should not repeat the same line 50 times). */
const noteCounts = (outs: FileOutput[]) => [...outs.reduce((m, o) => (o.note ? m.set(o.note, (m.get(o.note) ?? 0) + 1) : m), new Map<string, number>())];

export function ToolPage({ tool }: { tool: ToolMeta }) {
  // Files handed over from the home screen or the reader (only the ones this tool accepts).
  const handed = useHandedFiles((all) => {
    const ok = all.filter((f) => tool.accept.includes(extOf(f.name)));
    return tool.multiple ? ok : ok.slice(0, 1);
  });
  const [files, setFiles] = useState<File[]>(handed);
  useKeepFiles(files);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<FileOutput[] | null>(null);
  const [error, setError] = useState("");
  const [saveMsg, setSaveMsg] = useState("");
  const [naming, setNaming] = useState<NamingPrefs>(loadNaming);
  const preset = usePreset(); // settings picked in the quick menu (Windows app), if any
  const [opts, setOpts] = useState<Record<string, string>>(() => ({ ...Object.fromEntries((tool.options ?? []).map((o) => [o.id, o.default])), ...preset.opts }));
  const handle = useRef<RunHandle | null>(null);
  const [hintOpen, setHintOpen] = useState(""); // which option's (i) explanation is open
  const [delOrig, setDelOrig] = useState(false); // "delete the original after saving": off unless ticked, asked again before anything goes
  const deleter = useDeleter({ note: "Check your new file was saved first.", onGone: () => setDelOrig(false) });
  const [rerun, setRerun] = useState(false); // "Make it smallest": run again once the new setting is in place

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

  // Live preview (tools with livePreview): the tool runs for real in the background as options change, so the size shown is the
  // real one, and pressing the button reuses that very result. Memory only; nothing is saved or sent anywhere.
  const PREVIEW_MAX = 40 * 1024 * 1024; // above this the wait gets long on a low-end phone: just run it on the button
  const [preview, setPreview] = useState<{ key: string; state: "busy" | "done" | "error"; outs?: FileOutput[]; msg?: string } | null>(null);
  const previewHandle = useRef<RunHandle | null>(null);
  const inSize = files.reduce((s, f) => s + f.size, 0);
  const previewKey = JSON.stringify([files.map((f) => [f.name, f.size, f.lastModified]), opts]);
  const canPreview = !!tool.livePreview && files.length >= tool.minFiles && inSize <= PREVIEW_MAX && !results;

  const prepare = useCallback(async () => {
    const svgSide = Number(opts.svgsize) || 1000;
    return Promise.all(files.map(async (f) => ({
      name: f.name,
      data: extOf(f.name) === ".svg" ? await svgToPng(f, svgSide) : new Uint8Array(await f.arrayBuffer()),
    })));
  }, [files, opts]);

  useEffect(() => {
    previewHandle.current?.cancel();
    previewHandle.current = null;
    if (!canPreview || running) { setPreview(null); return; }
    let dead = false;
    setPreview({ key: previewKey, state: "busy" });
    const timer = setTimeout(async () => {
      try {
        const h = runTool(tool.id, await prepare(), opts, () => {});
        previewHandle.current = h;
        const outs = await h.promise;
        if (!dead) setPreview({ key: previewKey, state: "done", outs });
      } catch (e) {
        if (!dead && !(e instanceof CancelledError)) setPreview({ key: previewKey, state: "error", msg: e instanceof Error ? e.message : String(e) });
      }
    }, 600); // wait until the slider stops moving
    return () => { dead = true; clearTimeout(timer); previewHandle.current?.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey, canPreview, running]);

  const run = async () => {
    setError("");
    if (preview?.state === "done" && preview.key === previewKey && preview.outs) { setResults(preview.outs); setSaveMsg(""); return; } // already computed
    setSaveMsg("");
    setResults(null);
    setProgress(0);
    setRunning(true);
    try {
      const inputs = await prepare();
      handle.current = runTool(tool.id, inputs, opts, setProgress);
      setResults(await handle.current.promise);
    } catch (e) {
      if (!(e instanceof CancelledError)) { const m = e instanceof Error ? e.message : String(e); setError(m); showError(m); notifyIfAway({ title: `${tool.name} didn't finish`, text: `${canBrowse ? "Tap" : "Click"} to see what went wrong` }); }
    } finally {
      handle.current = null;
      setRunning(false);
    }
  };

  // Quick menu "start at once" choices: run as soon as the screen opens (once).
  const autoRan = useRef(false);
  useEffect(() => {
    if (!preset.auto || autoRan.current || files.length < tool.minFiles) return;
    autoRan.current = true;
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!rerun) return;
    setRerun(false);
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rerun]);

  const changeNaming = (p: NamingPrefs) => {
    setNaming(p);
    saveNaming(p);
  };

  // One output per input (e.g. Convert images): each file is named after its own input. The tool's own name already
  // has the new extension and is unique. Otherwise (e.g. Split) every part is named after the one input, numbered.
  const nameOf = (o: FileOutput, i: number) => {
    const total = results?.length ?? 1;
    const perFile = files.length > 1 && total > 1; // several files in, several out: each keeps its own name (a batch may leave out unreadable files)
    return perFile
      ? outputName(o.name, o.name, effective, i, effective.mode === "custom" ? total : 1)
      : outputName(files[0]!.name, o.name, effective, i, total);
  };

  // Only files opened from Browse on Android have a known place on the phone, so only those can be offered for deleting.
  const originals = canBrowse ? files.flatMap((f) => { const p = sourceOf(f); return p ? [{ path: p, name: f.name, size: f.size }] : []; }) : [];
  const save = async () => {
    if (!results) return;
    setError("");
    try {
      const how = await saveFiles(results.map((o, i) => ({ name: nameOf(o, i), data: o.data, mime: o.mime })), effective.mode === "replace");
      if (how === "cancelled") return setSaveMsg(NOT_SAVED);
      const what = results.length === 1 ? nameOf(results[0]!, 0) : `${results.length} files`;
      setSaveMsg(canBrowse ? `Sent ${what} to the app you chose.` : how === "picked" ? `Saved ${what}.` : `Saved ${what} (check your Downloads folder).`);
      if (!canBrowse) showOk(results.length === 1 ? `Saved as ${nameOf(results[0]!, 0)}` : `Saved ${results.length} files`); // on Android the Share sheet is the confirmation
      if (delOrig && originals.length) deleter.request(originals); // only after every file saved without a problem
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setError(m);
      showError(m);
    }
  };

  // A finished job must be impossible to miss: a green message, and the result brought into view.
  useEffect(() => {
    if (!results) return;
    addRecent(tool.id, files.map((f) => f.name)); // names only, once per finished job
    showOk(doneMessage(tool, inSize, results));
    notifyIfAway(doneNotice(tool, inSize, results));
    const t = setTimeout(() => document.querySelector(".result")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    return () => clearTimeout(t);
  }, [results]); // eslint-disable-line react-hooks/exhaustive-deps

  // Android: the bottom bar folds into one action button for this page (see BottomBar.tsx and .dock in styles.css).
  const barForced = useBarForced();
  const alreadySmall = !!results && results.every((r) => r.unchanged);
  const dock = canBrowse && !barForced && !alreadySmall;
  useEffect(() => { setBarForced(false); }, []);
  useEffect(() => {
    document.body.classList.toggle("has-dock", dock);
    return () => document.body.classList.remove("has-dock");
  }, [dock]);

  const outSize = results?.reduce((s, r) => s + r.data.length, 0) ?? 0;
  const previewBox = tool.livePreview && canPreview && preview && (
    <div className="preview" aria-live="polite">
      {preview.state === "busy" && <p className="muted">Working out the size…</p>}
      {preview.state === "done" && preview.outs && (() => {
        const out = preview.outs.reduce((n, r) => n + r.data.length, 0);
        const pct = inSize ? Math.round((out / inSize) * 100) : 100;
        return (
          <>
            {preview.outs.every((r) => r.unchanged)
              ? <p className="preview-size">Already as small as it gets at this setting.</p>
              : <p className="preview-size">{formatSize(inSize)} → <strong>{formatSize(out)}</strong> <span className="muted">· {pct < 1 ? "under 1" : pct}%</span></p>}
            {preview.outs.filter((r) => r.note && !r.unchanged).map((r, i) => <p key={i} className="muted preview-note">{r.note}</p>)}
          </>
        );
      })()}
      {preview.state === "error" && <p className="error">{preview.msg}</p>}
    </div>
  );
  // Options: the everyday ones show; rare ones wait under "More options". Each hint opens from its (i) button.
  const visible = (tool.options ?? []).filter((o) => !o.showIf || o.showIf.values.includes(opts[o.showIf.id] ?? ""));
  const basicOpts = visible.filter((o) => !o.advanced), moreOpts = visible.filter((o) => o.advanced);
  const field = (o: OptionField) => {
    const set = (v: string) => setOpts({ ...opts, [o.id]: v });
    const lid = `opt-${o.id}`;
    return (
      <Fragment key={o.id}>
        <div className="opt">
          <span className="opt-head">
            <span id={lid}>{o.label}</span>
            {o.hint && (
              <button type="button" className="info" aria-label={`About ${o.label}`} aria-expanded={hintOpen === o.id} onClick={() => setHintOpen(hintOpen === o.id ? "" : o.id)}>
                <Icon name="info" size={17} />
              </button>
            )}
          </span>
          {o.type === "slider" && o.slider ? (
            <span className="slider">
              {o.presets && (
                <span className="chips presets" role="group" aria-label={o.label}>
                  {o.presets.map((p) => <button key={p.value} type="button" className="chip" aria-pressed={opts[o.id] === p.value} disabled={running} onClick={() => set(p.value)}>{p.label}</button>)}
                </span>
              )}
              <Slider o={o} value={opts[o.id] ?? ""} labelledBy={lid} disabled={running} onCommit={set} />
              <span className="slider-ends"><span>{o.slider.minLabel}</span><span>{o.slider.maxLabel}</span></span>
            </span>
          ) : o.type === "select" ? (
            <select className="text" value={opts[o.id]} aria-labelledby={lid} disabled={running} onChange={(e) => set(e.target.value)}>
              {o.choices?.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          ) : (
            <input className="text" value={opts[o.id]} placeholder={o.placeholder} aria-labelledby={lid} disabled={running} onChange={(e) => set(e.target.value)} />
          )}
          {o.hint && hintOpen === o.id && <span className="muted opt-hint">{o.hint}</span>}
        </div>
        {o.type === "slider" && previewBox}
      </Fragment>
    );
  };

  // "Already as small as it gets": every file came back exactly as it was.
  const squeezeOpt = tool.options?.find((o) => o.id === "squeeze" && o.slider);
  const canGoSmaller = !!squeezeOpt && Number(opts.squeeze) < squeezeOpt.slider!.max;
  const makeSmallest = () => { setOpts({ ...opts, squeeze: String(squeezeOpt!.slider!.max) }); setRerun(true); };

  const modes: [NamingMode, string, boolean][] = [
    ["suffix", "Keep the original and add a suffix", true],
    ["replace", replaceOk ? "Replace the original" : "Replace the original (needs Chrome, Edge or the desktop app)", replaceOk],
    ["custom", "Choose my own name", true],
  ];

  return (
    <main className="tp">
      <BackLink />
      <div className="tool-head">
        <span className="ticon" aria-hidden="true"><Icon name={toolIcon(tool)} /></span>
        <h1>{tool.name}</h1>
        {tool.status !== "stable" && <span className={`tag tag-${tool.status}`} title={EARLY_NOTICE}>{tool.status}<span className="sr-only">: {EARLY_NOTICE}</span></span>}
      </div>
      <p className="lead">{firstSentence(tool.description)}</p>

      {!results && (
        <div className="tp-grid">
          <div className="tp-files">
          <DropZone accept={tool.accept} multiple={tool.multiple} onFiles={onFiles} />
          {files.length > 0 && (
            <ul className="files">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`}>
                  <FileIcon name={f.name} size={26} />
                  <span className="fname">{f.name} <span className="muted">({formatSize(f.size)})</span></span>
                  {tool.multiple && (
                    <>
                      <button className="icon" aria-label={`Move ${f.name} up`} disabled={i === 0 || running} onClick={() => move(i, -1)}><Icon name="up" size={18} /></button>
                      <button className="icon" aria-label={`Move ${f.name} down`} disabled={i === files.length - 1 || running} onClick={() => move(i, 1)}><Icon name="down" size={18} /></button>
                    </>
                  )}
                  <button className="icon" aria-label={`Remove ${f.name}`} disabled={running} onClick={() => setFiles(files.filter((_, j) => j !== i))}><Icon name="close" size={18} /></button>
                </li>
              ))}
            </ul>
          )}
          <p className="muted tp-priv"><Icon name="check" size={14} /> Nothing is uploaded. Everything happens on this device.</p>
          </div>
          <div className="tp-side">
          {tool.options && (
            <div className="panel">
              {basicOpts.map(field)}
              {moreOpts.length > 0 && (
                <details className="more-opts">
                  <summary>More options</summary>
                  {moreOpts.map(field)}
                </details>
              )}
            </div>
          )}
          {!canBrowse && (running ? (
            <div className="row">
              <progress value={progress} max={1} aria-label="Progress" />
              <button className="btn" onClick={() => handle.current?.cancel()}>Cancel</button>
            </div>
          ) : (
            <button className="btn primary big" disabled={files.length < tool.minFiles} onClick={run}>
              {tool.name}
            </button>
          ))}
          {files.length > 0 && files.length < tool.minFiles && (
            <p className="muted">Add at least {tool.minFiles} files.</p>
          )}
          </div>
        </div>
      )}

      {results && results.every((r) => r.unchanged) && (
        <section className="result result-card already" aria-label="Result">
          <span className="already-badge" aria-hidden="true"><Icon name="check" size={28} /></span>
          <h2>Already as small as it gets</h2>
          <p className="muted">{files.length === 1 ? files[0]!.name : `These ${files.length} files`} {files.length === 1 ? "is" : "are"} {formatSize(inSize)} and fully optimized. Nothing was changed.</p>
          {canGoSmaller && (
            <div className="already-offer">
              <p><strong>Want it smaller anyway?</strong></p>
              <p className="muted">{tool.id === "compress-pdf" ? "Turn pages into pictures. Text can't be selected or searched afterwards." : "Lower quality and fewer pixels."}</p>
              <button className="btn primary" onClick={makeSmallest}>Make it smallest</button>
            </div>
          )}
          <button className="btn ghost" onClick={() => { setResults(null); setFiles([]); setSaveMsg(""); }}>Keep my file as it is</button>
        </section>
      )}

      {results && !results.every((r) => r.unchanged) && (
        <section className="result result-card rs-grid" aria-label="Result">
          <div className="rs-pre">
            <h2 className="done">Ready to save</h2>
            <ResultPreview outs={results} ins={files} />
          </div>
          <div className="rs-act">
          {results.map((o, i) => (
            <p key={i} className="outname">{nameOf(o, i)}{results.length > 1 && <span className="muted"> · {results.length === files.length && `${formatSize(files[i]!.size)} → `}{formatSize(o.data.length)}</span>}</p>
          ))}
          <p className="muted">Size: {formatSize(inSize)} → {formatSize(outSize)}</p>
          {noteCounts(results).map(([note, n], i) => <p key={i} className="notice" role="note">{n > 1 ? `${n} files: ${note}` : note}</p>)}
          {!canBrowse && (
            <div className="row">
              <button className="btn primary big" onClick={save}>Save{results.length > 1 ? ` ${results.length} files` : ""}</button>
            </div>
          )}
          <p aria-live="polite" className="saved">{saveMsg}</p>
          {originals.length > 0 && effective.mode !== "replace" && (
            <label className="opt del-orig">
              <input type="checkbox" checked={delOrig} onChange={(e) => setDelOrig(e.target.checked)} />
              Delete the original {originals.length === 1 ? "file" : `${originals.length} files`} after saving <span className="muted">(you will be asked first)</span>
            </label>
          )}
          {deleter.ui}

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

          {!canBrowse && (
            <div className="row">
              <button className="btn" onClick={() => { setResults(null); setSaveMsg(""); }}>Back</button>
              <button className="btn" onClick={() => { setResults(null); setFiles([]); setSaveMsg(""); }}>Start over</button>
            </div>
          )}
          </div>
        </section>
      )}

      {error && <p className="error" role="alert">{error}</p>}
      {dock && createPortal(
        <div className="dock">
          {running ? (
            <progress className="dock-prog" value={progress} max={1} aria-label="Progress" />
          ) : results ? (
            <div className="dock-mini">
              <button className="linklike" onClick={() => { setResults(null); setSaveMsg(""); }}>Back to options</button>
              <button className="linklike" onClick={() => { setResults(null); setFiles([]); setSaveMsg(""); }}>Start over</button>
            </div>
          ) : files.length > 0 ? (
            <div className="dock-mini">
              <span>{files.length} {files.length === 1 ? "file" : "files"} · {formatSize(inSize)}</span>
              {tool.livePreview && canPreview && preview?.state === "done" && preview.outs && !preview.outs.every((r) => r.unchanged) && (
                <strong className="dock-est">→ about {formatSize(preview.outs.reduce((n, r) => n + r.data.length, 0))}</strong>
              )}
            </div>
          ) : null}
          <div className="dock-row">
            <button className="btn dock-up" aria-label="Show the menu" onClick={() => setBarForced(true)}><Icon name="up" size={20} /></button>
            {running ? (
              <button className="btn dock-go" onClick={() => handle.current?.cancel()}>Cancel</button>
            ) : results ? (
              <button className="btn primary dock-go" onClick={save}>Save{results.length > 1 ? ` ${results.length} files` : ""}</button>
            ) : (
              <button className="btn primary dock-go" disabled={files.length < tool.minFiles} onClick={run}>{dockLabel(tool.name, tool.multiple, files.length)}</button>
            )}
          </div>
        </div>,
        document.body,
      )}
    </main>
  );
}

/**
 * A slider with a number box beside it, kept in step. The thumb follows the finger at once (its own state);
 * the rest of the page catches up as low-priority work, so dragging stays smooth. Typed numbers are kept
 * between the slider's ends.
 */
function Slider({ o, value, labelledBy, disabled, onCommit }: { o: OptionField; value: string; labelledBy: string; disabled: boolean; onCommit: (v: string) => void }) {
  const { min, max, step } = o.slider!;
  const [v, setV] = useState(value);
  const [typed, setTyped] = useState<string | null>(null); // the box while the user is typing in it
  useEffect(() => setV(value), [value]);
  const clamp = (n: number) => String(Math.min(max, Math.max(min, Math.round(n / step) * step)));
  const commit = (s: string) => { setV(s); startTransition(() => onCommit(s)); };
  return (
    <span className="slider-row">
      <input type="range" min={min} max={max} step={step} value={v} aria-labelledby={labelledBy} disabled={disabled} onChange={(e) => commit(e.target.value)} />
      <input
        type="number" inputMode="numeric" className="slider-num" min={min} max={max} step={step} disabled={disabled}
        aria-label="Exact value" value={typed ?? v}
        onChange={(e) => {
          setTyped(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value.trim() !== "" && Number.isFinite(n) && n >= min && n <= max) commit(clamp(n));
        }}
        onBlur={() => { if (typed !== null) { const n = Number(typed); if (typed.trim() !== "" && Number.isFinite(n)) commit(clamp(n)); setTyped(null); } }}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
      />
    </span>
  );
}

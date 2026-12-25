import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { tools } from "../../core/registry";
import { DropZone } from "../DropZone";
import { formatSize } from "../format";
import { giveFiles, useHandedFiles, usePreset } from "../handoff";
import { canBrowse, sourceOf } from "../allfiles";
import { canGoBack, goBack, keepFiles, useKeepFiles, useLeaveGuard } from "../nav";
import { BackLink } from "../BackLink";
import { useDeleter } from "../useDeleter";
import { useGestureZoom } from "./zoom";
import { VIEW_EXTS } from "./kinds";
import { EARLY_NOTICE } from "../Home";
import { extOf, toolIcon, toolsFor } from "../looks";
import { PageCanvas, type PageGeo } from "./PageCanvas";
import { EditorContext, EditPage } from "./editor/EditPage";
import { EditPanel } from "./editor/EditPanel";
import { EditToolbar } from "./editor/EditToolbar";
import { useEditor } from "./editor/useEditor";
import { NeedsPassword, openPdf, renderDensity, type PDFDocumentProxy } from "./pdf";
import { buildPageText, countWords, findAll, rectsFor, snippet, type PageText, type Rect } from "./search";
import { Icon } from "../icons";

const MAX_MATCHES = 500;

// Real letter widths (any normal font): used to place the highlight inside a line of text.
let measureCtx: CanvasRenderingContext2D | null | undefined;
const measureText = (s: string): number => {
  if (measureCtx === undefined) { measureCtx = document.createElement("canvas").getContext("2d"); if (measureCtx) measureCtx.font = "32px sans-serif"; }
  return measureCtx ? measureCtx.measureText(s).width : s.length;
};
interface Match { page: number; rects: Rect[]; snippet: string }
interface Stats { busy: boolean; done: number; words: number; chars: number; empty: number }

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l5 5" />
  </svg>
);

const BookIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14" />
  </svg>
);
const LockIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6];
const drawEditor = (page: number, geo: PageGeo) => <EditPage page={page} geo={geo} />;
const THUMB_W = 104;

/** Design concept 05 "Reading Room": pages in the middle, page list on the left, tools for this file on the right. */
export default function Viewer() {
  const handed = useHandedFiles((all) => all.find((f) => extOf(f.name) === ".pdf") ?? null);
  const [file, setFile] = useState<File | null>(handed);
  useKeepFiles(file ? [file] : []);
  const cameFrom = useRef(handed !== null); // opened from another screen (Browse, Home, a tool): closing goes back there
  const source = canBrowse && file ? sourceOf(file) : undefined; // where the file is on the phone, if it came from Browse
  const deleter = useDeleter({ onGone: () => { keepFiles([]); goBack("#/browse"); } });
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [aspect, setAspect] = useState(1.414);
  const [pageW, setPageW] = useState(0); // page width at 100%, in CSS pixels
  const [zoom, setZoom] = useState(1);
  const [current, setCurrent] = useState(1);
  const [error, setError] = useState("");
  const [needPw, setNeedPw] = useState<NeedsPassword | null>(null);
  const [pw, setPw] = useState("");
  const [sheet, setSheet] = useState<"pages" | "tools" | null>(null); // phone: which bottom sheet is open
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [thumbRoot, setThumbRoot] = useState<HTMLElement | null>(null);
  const [fitW, setFitW] = useState(0);
  const [reading, setReading] = useState(false); // Reading mode: only the pages, nothing else
  const density = useMemo(renderDensity, []);
  const editor = useEditor(file);
  useLeaveGuard(() => editor.dirty);
  // Quick menu "Edit": turn the editor on once the pages are there.
  const startEdit = usePreset().edit;
  useEffect(() => { if (startEdit && doc) editor.setActive(true); }, [startEdit, doc]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reading mode also hides the app's top bar (outside this component), so it is flagged on <html>.
  useEffect(() => {
    if (!reading) return;
    document.documentElement.dataset.reading = "1";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setReading(false); };
    window.addEventListener("keydown", onKey);
    return () => {
      delete document.documentElement.dataset.reading;
      window.removeEventListener("keydown", onKey);
    };
  }, [reading]);

  // Full screen goes with Reading mode. If the browser leaves full screen (its own Esc or gesture), leave Reading mode too,
  // so one Esc always brings everything back. iPhones have no page full screen: Reading mode still works there.
  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) setReading(false); };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);
  useEffect(() => () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); }, []);

  const toggleReading = () => {
    if (editor.active) return; // finish editing first
    setSheet(null);
    if (!reading) {
      setReading(true);
      document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => { /* not allowed here: Reading mode only */ });
    } else {
      setReading(false);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    }
  };
  // Editing hides the app's top bar on phones, the same way.
  useEffect(() => {
    if (!editor.active) return;
    document.documentElement.dataset.editing = "1";
    return () => { delete document.documentElement.dataset.editing; };
  }, [editor.active]);
  useEffect(() => setSheet(null), [editor.tool, editor.active]); // the settings sheet belongs to the tool it was opened for
  const tick = useRef(0);

  const load = useCallback(async (f: File, password?: string) => {
    setError("");
    try {
      const d = await openPdf(new Uint8Array(await f.arrayBuffer()), password);
      const p1 = await d.getPage(1);
      const vp = p1.getViewport({ scale: 1 });
      setAspect(vp.height / vp.width);
      setPageW(vp.width * (96 / 72)); // PDF points -> CSS pixels at 100%
      setNeedPw(null);
      setPw("");
      setDoc(d);
      setCurrent(1);
    } catch (e) {
      if (e instanceof NeedsPassword) setNeedPw(e);
      else setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    if (file) void load(file);
  }, [file, load]);

  // Release pdf.js memory when the file changes or the viewer closes.
  useEffect(() => () => void doc?.loadingTask.destroy(), [doc]);

  // "Fit width": measure the reading area.
  useEffect(() => {
    if (!scroller) return;
    const ro = new ResizeObserver(([e]) => setFitW(Math.max(200, (e?.contentRect.width ?? 600) - 32)));
    ro.observe(scroller);
    return () => ro.disconnect();
  }, [scroller]);

  const width = Math.round(Math.min(pageW || fitW, fitW) * zoom);

  // Which page is in view: the first one whose bottom is below a third of the screen.
  const onScroll = () => {
    if (!scroller || tick.current) return;
    tick.current = requestAnimationFrame(() => {
      tick.current = 0;
      const line = scroller.scrollTop + scroller.clientHeight / 3;
      const pages = scroller.querySelectorAll<HTMLElement>(".pv-page");
      for (const el of pages) {
        if (el.offsetTop + el.offsetHeight > line) {
          setCurrent(Number(el.dataset.page));
          break;
        }
      }
    });
  };

  const goTo = (n: number) => {
    scroller?.querySelector<HTMLElement>(`.pv-page[data-page="${n}"]`)?.scrollIntoView({ block: "start" });
    setSheet(null);
  };

  // Pinch, double-tap and triple-tap zoom (shared with the Word and Excel views).
  const zoomTo = useGestureZoom({ scroller, content: () => (scroller ? [...scroller.querySelectorAll<HTMLElement>(":scope > .pv-page")] : []), zoom, setZoom, home: 1, min: ZOOMS[0], max: ZOOMS[ZOOMS.length - 1] });

  const step = (dir: 1 | -1) => {
    const next = dir > 0 ? ZOOMS.find((z) => z > zoom + 0.001) : ZOOMS.findLast((z) => z < zoom - 0.001);
    if (next) zoomTo(next);
  };

  const close = () => {
    if (editor.active && !editor.exit()) return;
    if (cameFrom.current && canGoBack()) return goBack(); // back to the page you came from, not to an empty start screen
    setDoc(null);
    setFile(null);
    setError("");
    setNeedPw(null);
  };

  // ---- Find text, and count words. Both read the page text once and keep it for the rest of the visit. ----
  const texts = useMemo(() => new Map<number, PageText>(), [doc]);
  const pageText = useCallback(async (d: PDFDocumentProxy, p: number): Promise<PageText> => {
    const hit = texts.get(p);
    if (hit) return hit;
    const page = await d.getPage(p);
    try {
      const t = buildPageText((await page.getTextContent()).items);
      texts.set(p, t);
      return t;
    } finally {
      page.cleanup();
    }
  }, [texts]);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [cur, setCur] = useState(0);
  const [busy, setBusy] = useState(""); // "12 / 80" while searching
  const [noText, setNoText] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => { setStats(null); setQuery(""); setSearchOpen(false); }, [doc]);

  useEffect(() => {
    if (!doc) return;
    const q = query.trim();
    setCur(0);
    if (!q) { setMatches([]); setBusy(""); setNoText(false); return; }
    let stop = false;
    const timer = setTimeout(async () => {
      const found: Match[] = [];
      let withText = 0;
      for (let p = 1; p <= doc.numPages && !stop; p++) {
        setBusy(p + " / " + doc.numPages);
        const pt = await pageText(doc, p);
        if (stop) return;
        if (pt.text.trim()) withText++;
        for (const [f, t] of findAll(pt.text, q, MAX_MATCHES - found.length)) found.push({ page: p, rects: rectsFor(pt, f, t, measureText), snippet: snippet(pt.text, f, t) });
        if (p % 8 === 0) setMatches([...found]);
        if (found.length >= MAX_MATCHES) break;
      }
      if (stop) return;
      setMatches(found);
      setBusy("");
      setNoText(withText === 0);
    }, 250);
    return () => { stop = true; clearTimeout(timer); };
  }, [doc, query, pageText]);

  // Jump to the current match and bring its highlight into view once the page has been drawn.
  const active = matches[cur];
  useEffect(() => {
    if (!active || !scroller) return;
    scroller.querySelector<HTMLElement>('.pv-page[data-page="' + active.page + '"]')?.scrollIntoView({ block: "start" });
    const look = () => scroller.querySelector<HTMLElement>(".pv-hit.active")?.scrollIntoView({ block: "center", inline: "nearest" });
    const t1 = setTimeout(look, 400), t2 = setTimeout(look, 1200);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [active, scroller]);

  const hitsByPage = useMemo(() => {
    const m = new Map<number, { rect: Rect; active: boolean }[]>();
    matches.forEach((mt, i) => {
      const arr = m.get(mt.page) ?? [];
      for (const r of mt.rects) arr.push({ rect: r, active: i === cur });
      m.set(mt.page, arr);
    });
    return m;
  }, [matches, cur]);

  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") { e.preventDefault(); setSearchOpen(true); setTimeout(() => searchRef.current?.select(), 0); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doc]);
  useEffect(() => { if (searchOpen) searchRef.current?.focus(); }, [searchOpen]);

  const closeSearch = () => { setSearchOpen(false); setQuery(""); };
  const hop = (d: 1 | -1) => matches.length && setCur((c) => (c + d + matches.length) % matches.length);

  const countAll = async () => {
    const d = doc;
    if (!d) return;
    let words = 0, chars = 0, empty = 0;
    setStats({ busy: true, done: 0, words, chars, empty });
    for (let p = 1; p <= d.numPages; p++) {
      const t = (await pageText(d, p)).text;
      if (!t.trim()) empty++;
      else { words += countWords(t); chars += t.replace(/\s/g, "").length; }
      if (p % 5 === 0) setStats({ busy: true, done: p, words, chars, empty });
    }
    setStats({ busy: false, done: d.numPages, words, chars, empty });
  };

  // No file yet (or it failed): the drop box.
  if (!file || (!doc && !needPw)) {
    return (
      <main className="narrow">
        <BackLink />
        <div className="tool-head">
          <span className="ticon" aria-hidden="true"><Icon name="read" /></span>
          <h1>Open & read a PDF</h1>
        </div>
        <p className="lead">See every page, zoom in, and use any tool on it. The file stays on this device.</p>
        <p className="notice" role="note"><span className="tag tag-beta">beta</span> {EARLY_NOTICE}</p>
        {file && !error ? (
          <p className="muted" aria-live="polite">Opening {file.name}…</p>
        ) : (
          <DropZone accept={VIEW_EXTS} multiple={false} onFiles={(f) => { const x = f[0]; if (!x) return; if (extOf(x.name) === ".pdf") setFile(x); else { giveFiles([x]); location.hash = "#/open"; } }} />
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </main>
    );
  }

  if (needPw) {
    return (
      <main className="narrow">
        <button className="back btn ghost" onClick={close}>← {cameFrom.current && canGoBack() ? "Back" : "Choose another file"}</button>
        <h1>{file.name}</h1>
        <form className="panel" onSubmit={(e) => { e.preventDefault(); void load(file, pw); }}>
          <label className="opt">
            {needPw.message}
            <input className="text" type="password" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
            <span className="muted">The password is used only to open the file here. It is not saved or sent anywhere.</span>
          </label>
          <div className="row"><button className="btn primary" type="submit" disabled={!pw}>Open</button></div>
        </form>
      </main>
    );
  }

  const pdfDoc = doc!;
  const n = pdfDoc.numPages;
  const actions = toolsFor([file], tools);
  const pageList = Array.from({ length: n }, (_, i) => i + 1);

  const toolsPanel = (
    <>
      <h2 className="pv-h">Tools for this file</h2>
      <div className="pv-actions">
        {actions.map((t) => (
          <a key={t.id} className="rowlink" href={`#/tool/${encodeURIComponent(t.id)}`} onClick={() => giveFiles([file])}>
            <span className="ticon" aria-hidden="true"><Icon name={toolIcon(t)} /></span>
            <span className="card-title">{t.name}</span>
            <span className="chev" aria-hidden="true">›</span>
          </a>
        ))}
      </div>
      <h2 className="pv-h">File details</h2>
      <p className="muted pv-details">PDF · {formatSize(file.size)} · {n} page{n === 1 ? "" : "s"}</p>
      {!stats && <button className="btn" onClick={countAll}>Count words</button>}
      {stats?.busy && <p className="muted pv-details" aria-live="polite">Counting… {stats.done} of {n} pages</p>}
      {stats && !stats.busy && (stats.words > 0 ? (
        <ul className="pv-stats" aria-live="polite">
          <li><strong>{stats.words.toLocaleString()}</strong> words</li>
          <li><strong>{stats.chars.toLocaleString()}</strong> characters, without spaces</li>
          <li>about <strong>{Math.max(1, Math.round(stats.words / 200))}</strong> min to read</li>
          {stats.empty > 0 && <li className="muted">{stats.empty} page{stats.empty === 1 ? " has" : "s have"} no text (pictures)</li>}
        </ul>
      ) : <p className="muted pv-details">No text found. This PDF looks like scans or pictures of pages.</p>)}
    </>
  );

  return (
    <div className={`pv${reading ? " pv-reading" : ""}${editor.active ? " pv-editing" : ""}`}>
      {reading && (
        <div className="pv-float">
          <span className="pv-pill" aria-live="polite">{current} / {n}</span>
          <button className="pv-lock" onClick={toggleReading} aria-label="Leave reading mode (Esc)" title="Leave reading mode (Esc)">
            <LockIcon />
          </button>
        </div>
      )}
      <div className="pv-bar">
        <button className="icon" onClick={close} aria-label="Close this file" title="Close"><Icon name="close" size={18} /></button>
        <span className="pv-name" title={file.name}>{file.name}</span>
        <span className="tag tag-beta" title={EARLY_NOTICE}>beta</span>
        <button className={"icon" + (searchOpen ? " on" : "")} onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))} aria-label="Find text in this PDF (Ctrl+F)" aria-pressed={searchOpen} title="Find text (Ctrl+F)"><SearchIcon /></button>
        <span className="pv-zoom">
          <button className="icon" onClick={() => step(-1)} aria-label="Zoom out" disabled={zoom <= ZOOMS[0]!}><Icon name="minus" size={18} /></button>
          <button className="btn ghost pv-pct" onClick={() => zoomTo(1)} title="Fit to width">{Math.round(zoom * 100)}%</button>
          <button className="icon" onClick={() => step(1)} aria-label="Zoom in" disabled={zoom >= ZOOMS[ZOOMS.length - 1]!}><Icon name="plus" size={18} /></button>
        </span>
        <span className="pv-count" aria-live="polite">Page {current} of {n}</span>
        <button className={"btn pv-editbtn" + (editor.active ? " on" : "")} aria-pressed={editor.active} onClick={() => (editor.active ? editor.exit() : editor.setActive(true))} title="Add text and shapes, cover things, highlight">
          <Icon name="pencil" size={16} /> <span>Edit</span>
        </button>
        {source && <button className="btn pv-delbtn" onClick={() => deleter.request([{ path: source, name: file.name, size: file.size }])} disabled={deleter.busy} aria-label="Delete this file"><Icon name="trash" size={16} /> <span>Delete</span></button>}
        <button className="btn pv-readbtn" onClick={toggleReading} disabled={editor.active} title={editor.active ? "Finish editing first" : "Hide everything except the pages"}>
          <BookIcon /> <span>Reading mode</span>
        </button>
      </div>

      {deleter.ui}
      {editor.active && <EditToolbar editor={editor} onDone={() => void editor.exit()} onStyle={() => setSheet(sheet === "tools" ? null : "tools")} />}

      {searchOpen && (
        <div className="pv-search" role="search">
          <input
            ref={searchRef} type="search" className="text" aria-label="Find text in this PDF" placeholder="Find in this PDF" value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); hop(e.shiftKey ? -1 : 1); } else if (e.key === "Escape") closeSearch(); }}
          />
          <span className="pv-found muted" aria-live="polite">
            {query.trim() ? (busy && !matches.length ? "Searching " + busy : matches.length ? (cur + 1) + " of " + matches.length + (matches.length >= MAX_MATCHES ? "+" : "") + (busy ? " …" : "") : noText ? "No text in this PDF (scans?)" : "No matches") : ""}
          </span>
          <button className="icon" onClick={() => hop(-1)} disabled={!matches.length} aria-label="Previous match" title="Previous (Shift+Enter)"><Icon name="up" size={18} /></button>
          <button className="icon" onClick={() => hop(1)} disabled={!matches.length} aria-label="Next match" title="Next (Enter)"><Icon name="down" size={18} /></button>
          <button className="icon" onClick={closeSearch} aria-label="Close search" title="Close (Esc)"><Icon name="close" size={18} /></button>
        </div>
      )}

      <div className="pv-body">
        <aside className={`pv-thumbs${sheet === "pages" ? " open" : ""}`} ref={setThumbRoot} aria-label="Pages">
          {pageList.map((p) => (
            <button key={p} className={`pv-thumb${p === current ? " on" : ""}`} onClick={() => goTo(p)} aria-label={`Go to page ${p}`} aria-current={p === current ? "page" : undefined}>
              <PageCanvas doc={pdfDoc} pageNo={p} width={THUMB_W} aspect={aspect} density={1} root={thumbRoot} label={`Page ${p} preview`} />
              <span>{p}</span>
            </button>
          ))}
        </aside>

        <EditorContext value={editor}>
        {/* A second finger means zoom: whatever the first one was drawing or moving is put back. */}
        <div className="pv-scroll" ref={setScroller} onScroll={onScroll} tabIndex={0} aria-label="Document pages"
          onPointerDownCapture={(e) => { if (sheet) setSheet(null); if (!e.isPrimary) { editor.gesture.current?.(); e.stopPropagation(); } }}>
          {fitW > 0 && pageList.map((p) => (
            <PageCanvas key={p} doc={pdfDoc} pageNo={p} width={width} aspect={aspect} density={density} root={scroller} label={`Page ${p}`} hits={hitsByPage.get(p)} overlay={editor.active ? drawEditor : undefined} />
          ))}
        </div>
        </EditorContext>

        <aside className={`pv-tools${sheet === "tools" ? " open" : ""}`} aria-label="Tools for this file">{editor.active ? <EditPanel editor={editor} /> : toolsPanel}</aside>
      </div>

      <nav className="pv-tabs" aria-label="Viewer">
        <button className={sheet === "pages" ? "on" : ""} onClick={() => setSheet(sheet === "pages" ? null : "pages")}><Icon name="menu" /><span>Pages</span></button>
        <button onClick={() => step(-1)} aria-label="Zoom out"><Icon name="minus" /><span>Smaller</span></button>
        <button onClick={() => step(1)} aria-label="Zoom in"><Icon name="plus" /><span>Bigger</span></button>
        <button onClick={toggleReading} aria-label="Reading mode"><BookIcon /><span>Read</span></button>
        <button className={sheet === "tools" ? "on" : ""} onClick={() => setSheet(sheet === "tools" ? null : "tools")}><Icon name="more" /><span>Tools</span></button>
      </nav>
    </div>
  );
}

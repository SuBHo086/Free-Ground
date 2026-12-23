import { useCallback, useEffect, useRef, useState } from "react";
import { searchTools, splitByStatus, tools } from "../core/registry";
import { DropZone } from "./DropZone";
import { FormatCard } from "./FormatCard";
import { formatSize } from "./format";
import { giveFiles, takePending } from "./handoff";
import { extOf, toolIcon, toolsFor } from "./looks";
import { VIEW_EXTS } from "./viewer/kinds";
import { canBrowse } from "./allfiles";
import { Icon } from "./icons";
import { FileIcon } from "./FileIcon";
import { desktop } from "./desktop";
import { QuickMenuGuide } from "./QuickMenuGuide";
import { keptFiles, useKeepFiles } from "./nav";
import { ago, loadRecent } from "./recent";
import { setSearch, useSearch, useSearchFocusTick } from "./searchStore";
import { FORMATS, READER, toolsForFormat } from "./shelf";
import { Tag, ToolCard, toolHref as href } from "./ToolCard";

export const EARLY_NOTICE =
  "This tool is in early development. It may break or not meet your expectations. We are working to make it better.";

const ALL_ACCEPT = [...new Set([...tools.flatMap((t) => t.accept), ...VIEW_EXTS])];

export function Home({ notFound }: { notFound: boolean }) {
  const query = useSearch();
  const [dropped, setDropped] = useState<File[]>(() => { const f = takePending(); return f.length ? f : keptFiles(); }); // files picked in the header on another page arrive here
  useKeepFiles(dropped);
  const search = useRef<HTMLInputElement>(null);
  const focusTick = useSearchFocusTick();
  const recent = useState(loadRecent)[0];

  useEffect(() => {
    const on = () => setDropped(takePending());
    window.addEventListener("fg-picked", on);
    return () => window.removeEventListener("fg-picked", on);
  }, []);

  // Ctrl+K (or "/") puts the cursor in the search box on this page.
  const focusSearch = useCallback(() => search.current?.focus(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) { e.preventDefault(); focusSearch(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focusSearch]);
  const tick0 = useRef(focusTick); // only a press made while Home is open moves the cursor
  useEffect(() => { if (focusTick !== tick0.current) { tick0.current = focusTick; focusSearch(); } }, [focusTick, focusSearch]);

  const onFiles = useCallback((f: File[]) => setDropped(f), []);
  const matches = toolsFor(dropped, tools);
  const searching = query.trim() !== "";
  const { stable, early } = splitByStatus(searchTools(query, tools));
  const canRead = dropped.length === 1 && VIEW_EXTS.includes(extOf(dropped[0]!.name));
  const readHref = dropped.length === 1 && extOf(dropped[0]!.name) === ".pdf" ? "#/view" : "#/open";
  const showReader = searchTools(query, [READER]).length > 0;
  const what = dropped.length === 1 ? dropped[0]!.name : `${dropped.length} files`;

  return (
    <main>
      {notFound && <p className="notice narrow" role="alert">That tool does not exist.</p>}
      {(!searching || dropped.length > 0) && <section className="shelf-hero">
        <div className="sh-text">
          <h1 className="display">What are you working with?</h1>
          <p className="sub">Drop any file here, or pick its format below. Everything happens on this device.</p>
        </div>
        <DropZone hero accept={ALL_ACCEPT} multiple onFiles={onFiles} picked={dropped} nextId="for-file" />
      </section>}

      {desktop && (
        <section className="home-qm" aria-label="Quick menu">
          <QuickMenuGuide />
        </section>
      )}

      {dropped.length > 0 && (
        <section id="for-file" aria-label="Tools for your file">
          <div className="matches-head">
            <h2>For {what} <span className="muted">({formatSize(dropped.reduce((s, f) => s + f.size, 0))})</span></h2>
            <button className="btn ghost" onClick={() => setDropped([])}>Clear</button>
          </div>
          <div className="rows">
            {canRead && (
              <a className="rowlink" href={readHref} onClick={() => giveFiles(dropped)}>
                <span className="ticon" aria-hidden="true"><Icon name="read" /></span>
                <span>
                  <span className="card-title">Open &amp; read <span className="tag tag-beta">beta</span></span>
                  <span className="card-desc">Look at it here, on this device.</span>
                </span>
                <span className="chev" aria-hidden="true">›</span>
              </a>
            )}
            {matches.length === 0 && !canRead && <p className="empty">No tool works with this file type yet.</p>}
            {matches.map((t) => (
              <a key={t.id} className="rowlink" href={href(t)} onClick={() => giveFiles(dropped)}>
                <span className="ticon" aria-hidden="true"><Icon name={toolIcon(t)} /></span>
                <span>
                  <span className="card-title">{t.name} <Tag tool={t} /></span>
                  <span className="card-desc">{t.description}</span>
                </span>
                <span className="chev" aria-hidden="true">›</span>
              </a>
            ))}
          </div>
        </section>
      )}

      <label className="home-search">
        <Icon name="search" size={18} />
        <input ref={search} type="search" placeholder="Search tools, e.g. merge" aria-label="Search tools" value={query} onChange={(e) => setSearch(e.target.value)} />
        <span className="kbd" aria-hidden="true">Ctrl K</span>
      </label>

      {searching ? (
        <>
          {stable.length > 0 && (
            <section aria-label="Tools"><h2>Tools</h2><div className="grid">{stable.map((t) => <ToolCard key={t.id} tool={t} />)}</div></section>
          )}
          {(early.length > 0 || showReader) && (
            <section aria-label="Early access tools">
              <h2>Early Access</h2>
              <p className="notice">{EARLY_NOTICE}</p>
              <div className="grid">
                {showReader && <ToolCard tool={READER} href="#/open" />}
                {early.map((t) => <ToolCard key={t.id} tool={t} />)}
              </div>
            </section>
          )}
          {stable.length === 0 && early.length === 0 && !showReader && <p className="empty">No tool matches "{query}".</p>}
        </>
      ) : (
        <>
          {canBrowse && (
            <section className="home-phone" aria-label="On this phone">
              <a className="card" href="#/browse">
                <span className="ticon" aria-hidden="true"><Icon name="phone" /></span>
                <span>
                  <span className="card-title">Browse this phone</span>
                  <span className="card-desc">Find your documents here. Allow access once, no file manager needed.</span>
                </span>
              </a>
            </section>
          )}

          <section aria-label="Browse by format">
            <div className="libhead"><h2>Browse by format</h2></div>
            <div className="shelf">{FORMATS.map((f) => <FormatCard key={f.id} f={f} count={toolsForFormat(f).length + (f.exts.some((e) => READER.accept.includes(e)) ? 1 : 0)} />)}</div>
          </section>

          {recent.length > 0 && (
            <section aria-label="Pick up where you left off">
              <div className="libhead"><h2>Pick up where you left off</h2></div>
              <div className="rlist">
                {recent.map((r) => {
                  const t = tools.find((x) => x.id === r.tool);
                  if (!t) return null;
                  return (
                    <a key={r.tool + r.label} className="rrow" href={href(t)}>
                      <FileIcon name={r.first} size={28} />
                      <span className="rrow-m"><b>{r.label}</b><small className="muted">{t.name} · {ago(r.at)}</small></span>
                      <span className="btn rrow-b">Use again</span>
                    </a>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { searchTools, splitByStatus, tools } from "../core/registry";
import type { ToolMeta } from "../core/types";
import { DropZone } from "./DropZone";
import { formatSize } from "./format";
import { giveFiles } from "./handoff";
import { categoryOf, extOf, toolIcon, toolsFor } from "./looks";
import { VIEW_EXTS } from "./viewer/kinds";
import { canBrowse } from "./allfiles";
import { Icon } from "./icons";
import { desktop } from "./desktop";
import { QuickMenuGuide } from "./QuickMenuGuide";

// The reader is not a file-to-file tool, so it is not in the registry; this card only shows it on the home grid.
const READER: ToolMeta = {
  id: "reader", name: "Open & read files", description: "Open PDF, text, tables, JSON, pictures, ZIP and more. Then use any tool on the file.",
  status: "beta", keywords: ["open", "read", "view", "viewer", "reader", "preview", "pdf", "json", "csv", "text", "markdown", "zip", "html", "txt", "code"], platforms: ["web"],
  accept: VIEW_EXTS, minFiles: 1, multiple: false,
};

export const EARLY_NOTICE =
  "This tool is in early development. It may break or not meet your expectations. We are working to make it better.";

const href = (t: ToolMeta) => `#/tool/${encodeURIComponent(t.id)}`;
const Tag = ({ tool }: { tool: ToolMeta }) => (tool.status !== "stable" ? <span className={`tag tag-${tool.status}`}>{tool.status}</span> : null);

export function ToolCard({ tool }: { tool: ToolMeta }) {
  return (
    <a className="card" href={href(tool)}>
      <span className="ticon" aria-hidden="true"><Icon name={toolIcon(tool)} /></span>
      <span>
        <span className="card-title">{tool.name} <Tag tool={tool} /></span>
        <span className="card-desc">{tool.description}</span>
      </span>
    </a>
  );
}

const ALL_ACCEPT = [...new Set([...tools.flatMap((t) => t.accept), ...VIEW_EXTS])];
const CATEGORIES = ["All", ...new Set(tools.map(categoryOf))];

export function Home({ notFound }: { notFound: boolean }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [dropped, setDropped] = useState<File[]>([]);
  const search = useRef<HTMLInputElement>(null);

  // Ctrl+K (or "/") jumps to search, like a command palette.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onFiles = useCallback((f: File[]) => setDropped(f), []);
  const matches = toolsFor(dropped, tools);
  const shown = searchTools(query, tools).filter((t) => cat === "All" || categoryOf(t) === cat);
  const { stable, early } = splitByStatus(shown);
  const canRead = dropped.length === 1 && VIEW_EXTS.includes(extOf(dropped[0]!.name));
  const readHref = dropped.length === 1 && extOf(dropped[0]!.name) === ".pdf" ? "#/view" : "#/open";
  const showReader = cat !== "Images" && searchTools(query, [READER]).length > 0;
  const what = dropped.length === 1 ? dropped[0]!.name : `${dropped.length} files`;

  return (
    <main>
      {notFound && <p className="notice narrow" role="alert">That tool does not exist.</p>}
      <p className="display">Start with a file.</p>
      <p className="sub">Merge, split, convert and tidy documents. Everything happens on this device.</p>
      <DropZone hero accept={ALL_ACCEPT} multiple onFiles={onFiles} picked={dropped} nextId="for-file" />

      {desktop && (
        <section className="home-qm" aria-label="Quick menu">
          <QuickMenuGuide />
        </section>
      )}

      {canBrowse && (
        <section className="home-phone" aria-label="On this phone">
          <div className="libhead"><h2>On this phone</h2></div>
          <a className="card" href="#/browse">
            <span className="ticon" aria-hidden="true"><Icon name="phone" /></span>
            <span>
              <span className="card-title">Browse this phone</span>
              <span className="card-desc">Find your documents here. Allow access once, no file manager needed.</span>
            </span>
          </a>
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

      <div className="libhead">
        <h2>All tools</h2>
        <div className="searchwrap">
          <input
            ref={search}
            className="search"
            type="search"
            placeholder="Search tools, e.g. merge"
            aria-label="Search tools"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className="kbd" aria-hidden="true">Ctrl K</span>
        </div>
      </div>
      <div className="chips" role="group" aria-label="Filter by file type">
        {CATEGORIES.map((c) => (
          <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>
        ))}
      </div>

      {stable.length > 0 && (
        <section aria-label="Tools">
          <div className="grid">{stable.map((t) => <ToolCard key={t.id} tool={t} />)}</div>
        </section>
      )}
      {(early.length > 0 || showReader) && (
        <section aria-label="Early access tools">
          <h2>Early Access</h2>
          <p className="notice">{EARLY_NOTICE}</p>
          <div className="grid">
            {showReader && (
              <a className="card" href="#/open">
                <span className="ticon" aria-hidden="true"><Icon name="read" /></span>
                <span>
                  <span className="card-title">{READER.name} <Tag tool={READER} /></span>
                  <span className="card-desc">{READER.description}</span>
                </span>
              </a>
            )}
            {early.map((t) => <ToolCard key={t.id} tool={t} />)}
          </div>
        </section>
      )}
      {stable.length === 0 && early.length === 0 && !showReader && <p className="empty">No tool matches "{query}".</p>}
    </main>
  );
}

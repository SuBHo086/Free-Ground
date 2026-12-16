import { lazy, Suspense, useEffect, useState } from "react";
import { getTool } from "../core/registry";
import { Home } from "./Home";
import { Settings } from "./Settings";
import { About } from "./About";
import { ToolPage } from "./ToolPage";
import { App as NativeApp } from "@capacitor/app";
import { canBrowse } from "./allfiles";
import { canGoBack, onNavigate, restoreScroll } from "./nav";
import { ToastHost } from "./toast";
import { Footer } from "./Footer";
import { FormatPage } from "./FormatPage";
import { formatById } from "./shelf";
import { pickToHome } from "./pickFiles";
import { requestSearchFocus, setSearch, useSearch } from "./searchStore";
import { Icon } from "./icons";
import { applyHomeLayout } from "./homeLayout";

applyHomeLayout(); // the home tile style chosen in Settings (Android only), set before the first screen is drawn
import { applyTheme, initialTheme, onDeviceThemeChange, switchTheme, type Theme } from "./theme";
import { desktop } from "./desktop";

// The reader brings pdf.js (~1.8 MB raw), so it loads only when someone opens it.
const Viewer = lazy(() => import("./viewer/Viewer"));
const Trash = lazy(() => import("./Trash")); // Android app only: restore or delete files moved to the Trash
const Browse = lazy(() => import("./Browse")); // Android app only: browse the phone for documents
const FileView = lazy(() => import("./viewer/FileView")); // everything that is not a PDF
const Ring = lazy(() => import("./Ring")); // Windows app: the round quick menu window
const EngineCheck = lazy(() => import("./EngineCheck")); // hidden: #/engine-check
const QuickMenuIntro = lazy(() => import("./QuickMenuGuide").then((m) => ({ default: m.QuickMenuIntro }))); // Windows app: pop-up on opening

// Tiny hash router: "#/tool/<id>" opens a tool, anything else is the home screen.
const useHash = () => {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    history.scrollRestoration = "manual"; // we put each page back where you left it ourselves (see nav.ts)
    const on = () => {
      const back = onNavigate(location.hash, window.scrollY); // a step back returns to the old scroll place
      setHash(location.hash);
      if (back === null) window.scrollTo(0, 0); else restoreScroll(back);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return hash;
};

const Sun = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4.5" />
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
const Moon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </svg>
);

const Gear = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </svg>
);

function ThemeButton() {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  useEffect(() => onDeviceThemeChange((t) => { setTheme(t); applyTheme(t); }), []);
  useEffect(() => {
    const on = (e: Event) => setTheme((e as CustomEvent<Theme>).detail); // changed from Settings
    window.addEventListener("fg-theme", on);
    return () => window.removeEventListener("fg-theme", on);
  }, []);
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <button
      className="theme-btn"
      aria-label={`Switch to ${next === "dark" ? "night" : "day"} mode`}
      title={next === "dark" ? "Night mode" : "Day mode"}
      onClick={(e) => {
        // Keyboard presses have no pointer position: start the wave from the button's centre.
        const r = e.currentTarget.getBoundingClientRect();
        const x = e.clientX || r.left + r.width / 2;
        const y = e.clientY || r.top + r.height / 2;
        switchTheme(next, setTheme, x, y);
      }}
    >
      {theme === "dark" ? <Sun /> : <Moon />}
    </button>
  );
}

/** The search box in the header (wide screens) and the search button (phones): both lead to the results on Home. */
function HeaderSearch() {
  const q = useSearch();
  const toHome = () => { if (location.hash !== "" && location.hash !== "#/") location.hash = "#/"; };
  return (
    <>
      <label className="top-search">
        <Icon name="search" size={15} />
        <input type="search" placeholder="Search tools, e.g. merge" aria-label="Search tools" value={q} onChange={(e) => { setSearch(e.target.value); toHome(); }} />
        <span className="kbd" aria-hidden="true">Ctrl K</span>
      </label>
      <button className="theme-btn top-search-btn" aria-label="Search tools" onClick={() => { toHome(); requestSearchFocus(); }}><Icon name="search" /></button>
    </>
  );
}

/** "+ Open file" in the header: pick files anywhere, and land on Home with the list of tools for them. */
function OpenFile() {
  return (
    <label className="btn primary top-open">
      <Icon name="plus" size={16} /> <span>Open file</span>
      <input className="vh" type="file" multiple onChange={(e) => {
        const f = [...(e.target.files ?? [])];
        e.target.value = "";
        pickToHome(f);
      }} />
    </label>
  );
}

export function App() {
  const hash = useHash();
  // Android Back: step back through the app screens (home leaves the app), instead of closing it from deep inside.
  useEffect(() => {
    if (!canBrowse) return;
    const h = NativeApp.addListener("backButton", () => {
      const open = document.querySelector<HTMLElement>(".dlg-back"); // a question box is open: Back closes it first
      if (open) return open.click();
      if (canGoBack()) history.back(); else void NativeApp.exitApp(); // from Home (or a fresh start) Back leaves the app
    });
    return () => void h.then((x) => x.remove());
  }, []);
  const id = hash.startsWith("#/tool/") ? decodeURIComponent(hash.slice(7)) : null;
  const found = id ? getTool(id) : undefined;
  const tool = found?.hidden ? undefined : found; // a hidden tool has no page of its own
  const viewing = hash === "#/view";
  const opening = hash === "#/open";
  const browsing = hash === "#/browse";
  const trashing = hash === "#/trash";
  const settings = hash === "#/settings";
  const about = hash === "#/about";
  const format = hash.startsWith("#/format/") ? formatById(decodeURIComponent(hash.slice(9))) : undefined;
  if (hash === "#/engine-check") return <Suspense fallback={null}><div className="page"><EngineCheck /></div></Suspense>;
  if (hash === "#/ring") return <Suspense fallback={null}><Ring /></Suspense>;
  if (hash === "#/quick") return null; // a blink while the quick menu opens a tool
  return (
    <>
      <header className="top">
        <div className="top-in">
          <a className="brand" href="#/"><img className="logo" src="icons/icon-192.png" alt="" width="28" height="28" />Free Ground</a>
          {hash !== "" && hash !== "#/" && <span className="top-sep" aria-hidden="true" />}
          <HeaderSearch />
          <span className="top-where">{viewing ? "Reader" : browsing ? "Browse this phone" : trashing ? "Trash" : format ? format.name : opening ? "Open a file" : settings ? "Settings" : about ? "About" : tool ? tool.name : ""}</span>
          <span className="top-right">
            <OpenFile />
            <a className="theme-btn" href="#/settings" aria-label="Settings" title="Settings"><Gear /></a>
            <ThemeButton />
          </span>
        </div>
      </header>
      {desktop && <Suspense fallback={null}><QuickMenuIntro /></Suspense>}
      <div className="page">
        {viewing ? (
          <Suspense fallback={<p className="muted">Loading the reader…</p>}><Viewer /></Suspense>
        ) : trashing ? (
          <Suspense fallback={<p className="muted">Loading…</p>}><Trash /></Suspense>
        ) : browsing ? (
          <Suspense fallback={<p className="muted">Loading…</p>}><Browse /></Suspense>
        ) : opening ? (
          <Suspense fallback={<p className="muted">Loading…</p>}><FileView /></Suspense>
        ) : settings ? (
          <Settings />
        ) : about ? (
          <About />
        ) : hash.startsWith("#/format/") ? (
          <FormatPage id={decodeURIComponent(hash.slice(9))} />
        ) : tool ? (
          <ToolPage key={tool.id} tool={tool} />
        ) : (
          <Home notFound={id !== null} />
        )}
        <Footer />
      <ToastHost />
      </div>
    </>
  );
}

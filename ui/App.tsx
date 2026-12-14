import { lazy, Suspense, useEffect, useState } from "react";
import { getTool } from "../core/registry";
import { Home } from "./Home";
import { Settings } from "./Settings";
import { About } from "./About";
import { ToolPage } from "./ToolPage";
import { App as NativeApp } from "@capacitor/app";
import { backTarget, canBrowse } from "./allfiles";
import { applyTheme, initialTheme, onDeviceThemeChange, switchTheme, type Theme } from "./theme";
import { desktop } from "./desktop";

// The reader brings pdf.js (~1.8 MB raw), so it loads only when someone opens it.
const Viewer = lazy(() => import("./viewer/Viewer"));
const Browse = lazy(() => import("./Browse")); // Android app only: browse the phone for documents
const FileView = lazy(() => import("./viewer/FileView")); // everything that is not a PDF
const Ring = lazy(() => import("./Ring")); // Windows app: the round quick menu window
const QuickMenuIntro = lazy(() => import("./QuickMenuGuide").then((m) => ({ default: m.QuickMenuIntro }))); // Windows app: pop-up on opening

// Tiny hash router: "#/tool/<id>" opens a tool, anything else is the home screen.
const useHash = () => {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => {
      setHash(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return hash;
};

// True only once the service worker has finished storing the app for offline use.
const useOfflineReady = () => {
  const [ready, setReady] = useState(canBrowse); // the phone app is always offline-ready
  useEffect(() => {
    if ("serviceWorker" in navigator && import.meta.env.PROD) navigator.serviceWorker.ready.then(() => setReady(true));
  }, []);
  return ready;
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

export function App() {
  const hash = useHash();
  // Android Back: step back through the app screens (home leaves the app), instead of closing it from deep inside.
  useEffect(() => {
    if (!canBrowse) return;
    const h = NativeApp.addListener("backButton", () => {
      const to = backTarget(location.hash);
      if (to) location.hash = to; else void NativeApp.exitApp();
    });
    return () => void h.then((x) => x.remove());
  }, []);
  const offlineReady = useOfflineReady();
  const id = hash.startsWith("#/tool/") ? decodeURIComponent(hash.slice(7)) : null;
  const found = id ? getTool(id) : undefined;
  const tool = found?.hidden ? undefined : found; // a hidden tool has no page of its own
  const viewing = hash === "#/view";
  const opening = hash === "#/open";
  const browsing = hash === "#/browse";
  const settings = hash === "#/settings";
  const about = hash === "#/about";
  if (hash === "#/ring") return <Suspense fallback={null}><Ring /></Suspense>;
  if (hash === "#/quick") return null; // a blink while the quick menu opens a tool
  return (
    <>
      <header className="top">
        <div className="top-in">
          <a className="brand" href="#/"><img className="logo" src="icons/icon-192.png" alt="" width="28" height="28" />Free Ground</a>
          <span className="top-sep" aria-hidden="true" />
          <span className="top-where">{viewing ? "Reader" : browsing ? "Browse this phone" : opening ? "Open a file" : settings ? "Settings" : about ? "About" : tool ? tool.name : "All tools"}</span>
          <span className="top-right">
            <span className="top-status">{offlineReady ? "Works offline" : "On this device"}</span>
            <a className="theme-btn" href="#/settings" aria-label="Settings" title="Settings"><Gear /></a>
            <ThemeButton />
          </span>
        </div>
      </header>
      {desktop && <Suspense fallback={null}><QuickMenuIntro /></Suspense>}
      <div className="page">
        {viewing ? (
          <Suspense fallback={<p className="muted">Loading the reader…</p>}><Viewer /></Suspense>
        ) : browsing ? (
          <Suspense fallback={<p className="muted">Loading…</p>}><Browse /></Suspense>
        ) : opening ? (
          <Suspense fallback={<p className="muted">Loading…</p>}><FileView /></Suspense>
        ) : settings ? (
          <Settings />
        ) : about ? (
          <About />
        ) : tool ? (
          <ToolPage key={tool.id} tool={tool} />
        ) : (
          <Home notFound={id !== null} />
        )}
        <footer className="foot">
          <p>Your files never leave this device. No uploads, no accounts, no tracking.</p>
          <p>Designed and built by <strong>SuBHo</strong> · <a href="#/about">About</a> · <a href="#/settings">Settings</a></p>
        </footer>
      </div>
    </>
  );
}

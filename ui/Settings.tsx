import { BackLink } from "./BackLink";
import { clearRecent, recentEnabled, setRecentEnabled } from "./recent";
import { allFiles, canBrowse } from "./allfiles";
import { VERSION } from "./version";
import { applyHomeLayout, HOME_LAYOUTS, loadHomeLayout, saveHomeLayout, type HomeLayout } from "./homeLayout";
import { useEffect, useState } from "react";
import { defaultNaming, type NamingPrefs } from "../core/naming";
import { ACCENTS, applyAccent, DEFAULT_ACCENT, setAccent, storedAccent } from "./accent";
import { loadNaming, saveNaming } from "./prefs";
import { canReplaceInPlace } from "./save";
import { followDevice, initialTheme, storedTheme, switchTheme, type Theme } from "./theme";
import { desktop } from "./desktop";
import { QuickMenuGuide } from "./QuickMenuGuide";
import { canNotify, notifyAllowed, notifyOn, setNotify } from "./notify";

type ThemeChoice = Theme | "device";

export function Settings() {
  const [accent, setAccentState] = useState(storedAccent);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>(() => storedTheme() ?? "device");
  const [naming, setNaming] = useState<NamingPrefs>(loadNaming);
  const [cleared, setCleared] = useState(false);
  const [home, setHome] = useState<HomeLayout>(loadHomeLayout);
  const [recentOn, setRecentOn] = useState(recentEnabled);
  const [recentCleared, setRecentCleared] = useState(false);
  const replaceOk = canReplaceInPlace();

  // The header's day/night button can change the theme while this page is open.
  useEffect(() => {
    const on = (e: Event) => {
      setTheme((e as CustomEvent<Theme>).detail);
      setThemeChoice(storedTheme() ?? "device");
    };
    window.addEventListener("fg-theme", on);
    return () => window.removeEventListener("fg-theme", on);
  }, []);

  const pickAccent = (id: string) => {
    setAccent(id);
    setAccentState(id);
    setCleared(false);
  };

  const pickTheme = (c: ThemeChoice, el: HTMLElement) => {
    setThemeChoice(c);
    setCleared(false);
    if (c === "device") return followDevice(setTheme);
    if (c === theme) { switchTheme(c, setTheme, 0, 0); return; } // just remember it, no wave needed
    const r = el.getBoundingClientRect();
    switchTheme(c, setTheme, r.left + r.width / 2, r.top + r.height / 2);
  };

  const changeNaming = (p: NamingPrefs) => {
    setNaming(p);
    saveNaming(p);
    setCleared(false);
  };

  const forget = () => {
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith("freeground.")) localStorage.removeItem(k);
    } catch {
      /* storage blocked: nothing was stored */
    }
    applyAccent(DEFAULT_ACCENT);
    setAccentState(DEFAULT_ACCENT);
    setHome("standard");
    setRecentOn(true);
    applyHomeLayout("standard");
    setNaming(defaultNaming);
    setThemeChoice("device");
    followDevice(setTheme);
    setCleared(true);
  };

  return (
    <main className="settings">
      <BackLink />
      <h1>Settings</h1>
      <p className="muted">Saved only in this browser on this device. Nothing is sent anywhere.</p>

      {desktop && (
        <fieldset>
          <legend>Quick menu</legend>
          <QuickMenuGuide heading={false} />
        </fieldset>
      )}

      {canNotify && <JobNotices key={String(cleared)} />}
      {canBrowse && <PhoneFiles />}
      {canBrowse && <HomeLayoutPicker now={home} onPick={(l) => { setHome(l); saveHomeLayout(l); setCleared(false); }} />}

      <fieldset>
        <legend>Colour</legend>
        <div className="swatches" role="radiogroup" aria-label="Accent colour">
          {ACCENTS.map((a) => (
            <label key={a.id} className={`swatch${accent === a.id ? " on" : ""}`}>
              <input type="radio" name="accent" className="vh" checked={accent === a.id} onChange={() => pickAccent(a.id)} />
              <span className="dotc" style={{ background: a.hex }} aria-hidden="true" />
              {a.name}
            </label>
          ))}
        </div>
        <p className="hint">Terracotta is the default. Purple is the colour of the app icon.</p>
      </fieldset>

      <fieldset>
        <legend>Day or night</legend>
        {([["device", "Follow my device"], ["light", "Always day"], ["dark", "Always night"]] as const).map(([c, label]) => (
          <label key={c} className="opt">
            <input type="radio" name="theme" checked={themeChoice === c} onChange={(e) => pickTheme(c, e.currentTarget)} />
            {label}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Recent jobs</legend>
        <label className="opt">
          <input type="checkbox" checked={recentOn} onChange={(e) => { setRecentOn(e.target.checked); setRecentEnabled(e.target.checked); setRecentCleared(false); }} />
          Show recent jobs on the home shelf
        </label>
        <p className="hint">Only the file name and the tool used are remembered, on this device. Never the file itself.</p>
        <button className="btn" onClick={() => { clearRecent(); setRecentCleared(true); }}>Clear recent jobs</button>
        <p aria-live="polite" className="saved">{recentCleared ? "Cleared." : ""}</p>
      </fieldset>

      <fieldset>
        <legend>Names of saved files</legend>
        <label className="opt">
          <input type="radio" name="naming" checked={naming.mode !== "replace" || !replaceOk} onChange={() => changeNaming({ ...naming, mode: "suffix" })} />
          Keep the original and save a new copy
        </label>
        <label className="opt">
          <input type="radio" name="naming" disabled={!replaceOk} checked={naming.mode === "replace" && replaceOk} onChange={() => changeNaming({ ...naming, mode: "replace" })} />
          Replace the original file{replaceOk ? " (you confirm each time)" : " (not possible in this browser)"}
        </label>
        {(naming.mode !== "replace" || !replaceOk) && (
          <label className="opt">Add to the end of the name (you can clear it)
            <input className="text" value={naming.suffix} placeholder="nothing added" onChange={(e) => changeNaming({ ...naming, suffix: e.target.value })} />
          </label>
        )}
        <p className="hint">You can still change this on each tool before saving.</p>
      </fieldset>

      <fieldset className="app-card">
        <legend>About this app</legend>
        <div className="app-row">
          <img src="icons/icon-192.png" width="40" height="40" alt="" />
          <div><strong>Free Ground</strong> <span className="muted">v{VERSION}</span><p className="hint">Designed and built by SuBHo. Free, offline, no tracking.</p></div>
          <a className="btn" href="#/about">About</a>
        </div>
      </fieldset>

      <fieldset>
        <legend>Forget my settings</legend>
        <p className="hint">Removes everything Free Ground has stored in this browser (only these settings: we never store your files).</p>
        <button className="btn" onClick={forget}>Forget everything</button>
        <p aria-live="polite" className="saved">{cleared ? "Done. Everything is back to the start." : ""}</p>
      </fieldset>
    </main>
  );
}

/** Phone and Windows apps: a notification when a job ends while another app is open. */
function JobNotices() {
  const [on, setOn] = useState(notifyOn);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => { if (notifyOn()) void notifyAllowed(false).then((ok) => setBlocked(!ok)).catch(() => {}); }, []);
  const change = async (want: boolean) => {
    const ok = !want || (await notifyAllowed(true).catch(() => false));
    setBlocked(!ok);
    setNotify(want && ok);
    setOn(want && ok);
  };
  return (
    <fieldset>
      <legend>Notifications</legend>
      <label className="opt">
        <input type="checkbox" checked={on} onChange={(e) => void change(e.target.checked)} />
        Tell me when a job finishes
      </label>
      <p className="hint">Only when you're in another app. File names are never shown.</p>
      <p aria-live="polite" className="hint">{!blocked ? "" : desktop ? "Notifications are off in Windows. Turn them on in Windows Settings, under System, then Notifications, and try again." : "Notifications are blocked for Free Ground. Allow them in your phone's settings, then try again."}</p>
    </fieldset>
  );
}

/** Android: how the tool tiles look on the home screen. Each choice shows a tiny picture of itself. */
function HomeLayoutPicker({ now, onPick }: { now: HomeLayout; onPick: (l: HomeLayout) => void }) {
  return (
    <fieldset>
      <legend>Home screen tiles</legend>
      <div className="hl" role="radiogroup" aria-label="Home screen tiles">
        {HOME_LAYOUTS.map((l) => (
          <label key={l.id} className={`hl-opt${now === l.id ? " on" : ""}`}>
            <input type="radio" name="homelayout" className="vh" checked={now === l.id} onChange={() => onPick(l.id)} />
            <span className={`hl-prev hl-${l.id}`} aria-hidden="true">{Array.from({ length: l.id === "compact" ? 6 : l.id === "long" ? 3 : 4 }, (_, i) => <i key={i} />)}</span>
            <strong>{l.name}</strong>
            <span className="muted">{l.hint}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Android: is the app allowed to see files, and what is waiting in the Trash. */
function PhoneFiles() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [trashed, setTrashed] = useState<number | null>(null);
  useEffect(() => {
    void allFiles.status().then((s) => setAllowed(s.granted)).catch(() => setAllowed(false));
    void allFiles.trashList().then((r) => setTrashed(r.items.length)).catch(() => setTrashed(null));
  }, []);
  return (
    <fieldset>
      <legend>Files on this phone</legend>
      <div className="kv"><span>Access to your files</span><strong className={allowed ? "ok" : ""}>{allowed === null ? "…" : allowed ? "Allowed" : "Not allowed"}</strong></div>
      {allowed === false && <button className="btn" onClick={() => void allFiles.request()}>Allow access</button>}
      <div className="kv"><span>Trash</span><a href="#/trash">{trashed === null ? "Open" : `${trashed} ${trashed === 1 ? "file" : "files"}`} ›</a></div>
      <p className="hint">Free Ground only deletes a file when you pick it and confirm, and it goes to the Trash first.</p>
    </fieldset>
  );
}

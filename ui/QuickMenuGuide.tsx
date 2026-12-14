import { useCallback, useEffect, useRef, useState } from "react";
import { desktop } from "./desktop";
import { Icon } from "./icons";
import { checkShortcut, keyCaps, pretty, type Checked } from "./shortcut";

// Windows app only: how to use the quick menu, with the shortcut in use and a way to change it.
// Shown on the home screen, in Settings, and (until switched off) as a pop-up when the app opens.

interface Info { shortcut: string; active: boolean }

export function useShortcutInfo() {
  const [info, setInfo] = useState<Info | null>(null);
  const load = useCallback(() => { void desktop?.core.invoke<Info>("get_shortcut").then(setInfo).catch(() => setInfo(null)); }, []);
  useEffect(load, [load]);
  return { info, reload: load };
}

export const Keys = ({ s }: { s: string }) => (
  <span className="keys" aria-label={pretty(s)}>{keyCaps(s).map((k, i) => <kbd key={i}>{k}</kbd>)}</span>
);

export function QuickMenuGuide({ heading = true }: { heading?: boolean }) {
  const { info, reload } = useShortcutInfo();
  const [changing, setChanging] = useState(false);
  const [press, setPress] = useState<Checked | null>(null);
  const [msg, setMsg] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (changing) box.current?.focus(); }, [changing]);
  if (!desktop || !info) return null;

  const save = async () => {
    if (!press?.ok) return;
    try {
      await desktop!.core.invoke("set_shortcut", { shortcut: press.shortcut });
      setChanging(false); setPress(null); setMsg(`Saved. The quick menu now opens with ${pretty(press.shortcut)}.`); reload();
    } catch (e) { setPress({ ok: false, why: String(e) }); }
  };

  return (
    <div className="qm">
      {heading && <h2 className="qm-title"><Icon name="grid" size={20} /> Quick menu</h2>}
      <ol className="qm-steps">
        <li><span className="qm-n">1</span>Select a file in File Explorer or on the desktop</li>
        <li><span className="qm-n">2</span>Press <Keys s={info.shortcut} /></li>
        <li><span className="qm-n">3</span>Pick what to do in the circle</li>
      </ol>
      {!info.active && <p className="notice" role="alert">These keys are taken by another program, so the quick menu is off. Change the shortcut below.</p>}
      {!changing ? (
        <button className="btn" onClick={() => { setChanging(true); setPress(null); setMsg(""); }}>Change shortcut</button>
      ) : (
        <div className="qm-change">
          <div ref={box} className={"qm-capture" + (press?.ok ? " ok" : "")} tabIndex={0} role="textbox" aria-label="Press the new shortcut keys"
            onKeyDown={(e) => {
              if (e.key === "Tab") return;
              e.preventDefault();
              if (e.key === "Escape" && !e.ctrlKey && !e.altKey && !e.shiftKey) { setChanging(false); return; }
              if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return; // wait for the main key
              setPress(checkShortcut({ ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey, code: e.code }));
            }}>
            {press?.ok ? <Keys s={press.shortcut} /> : <span className="muted">Press the new keys, for example Ctrl + Alt + G</span>}
          </div>
          {press && !press.ok && <p className="error" role="alert">{press.why}</p>}
          <div className="row">
            <button className="btn primary" disabled={!press?.ok} onClick={save}>Save</button>
            <button className="btn ghost" onClick={() => { setChanging(false); setPress(null); }}>Cancel</button>
          </div>
        </div>
      )}
      {msg && <p className="saved" aria-live="polite">{msg}</p>}
    </div>
  );
}

const INTRO_KEY = "freeground.quickmenu.intro";
let shownThisLaunch = false;

/** Pop-up when the Windows app opens, until the user ticks "Don't show this again". */
export function QuickMenuIntro() {
  const [open, setOpen] = useState(() => {
    if (!desktop || shownThisLaunch) return false;
    try { return localStorage.getItem(INTRO_KEY) !== "off"; } catch { return true; }
  });
  const [never, setNever] = useState(false);
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) { shownThisLaunch = true; ok.current?.focus(); } }, [open]);
  if (!open) return null;
  const close = () => {
    if (never) try { localStorage.setItem(INTRO_KEY, "off"); } catch { /* not remembered */ }
    setOpen(false);
  };
  return (
    <div className="qm-overlay" onKeyDown={(e) => e.key === "Escape" && close()}>
      <div className="qm-dialog" role="dialog" aria-modal="true" aria-labelledby="qm-intro-title">
        <h2 id="qm-intro-title" className="qm-title"><Icon name="grid" size={20} /> Work faster with the quick menu</h2>
        <QuickMenuGuide heading={false} />
        <label className="check"><input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} /> Don't show this again</label>
        <div className="row"><button ref={ok} className="btn primary" onClick={close}>Got it</button></div>
        <p className="muted qm-foot">You can always find this on the home screen and in Settings.</p>
      </div>
    </div>
  );
}

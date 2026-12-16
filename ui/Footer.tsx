import { VERSION } from "./version";

/** The line at the bottom of every page: who made it, what it promises, where to learn more. */
export function Footer() {
  return (
    <footer className="foot">
      <img className="foot-logo" src="icons/icon-192.png" alt="" width="40" height="40" />
      <div className="foot-main">
        <p className="foot-name"><strong>Free Ground</strong> <span className="muted">v{VERSION}</span></p>
        <p className="muted">Your files never leave this device. No uploads, no accounts, no tracking.</p>
      </div>
      <div className="foot-by">
        <p>Designed and built by <strong>SuBHo</strong></p>
        <p className="muted"><a href="#/about">About</a> · <a href="#/settings">Settings</a></p>
      </div>
    </footer>
  );
}

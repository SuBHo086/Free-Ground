// About Free Ground: why it exists and who built it. Only the Instagram button leaves the app: the user's own browser opens it.
import { useState } from "react";
import { BackLink } from "./BackLink";
import { showToast } from "./toast";
import { VERSION } from "./version";

// The words about the developer: edit them here.
const DEV = {
  name: "SuBHo",
  initials: "SB",
  role: "Designer and builder of Free Ground",
  line: "Student and builder · India",
  why: "I wanted a place where a PDF can be merged, shrunk or read with no account, no upload and no internet, even on a cheap phone.",
  links: [
    { label: "Website", value: "free-ground.vercel.app" },
  ],
};
const BUILT_WITH: [string, string, string][] = [
  ["pdf.js", "Apache-2.0", "shows PDF pages"],
  ["MuPDF", "AGPL-3.0", "edits words and removes text"],
  ["pdf-lib", "MIT", "saves PDFs"],
  ["React", "MIT", "the screens"],
  ["Tauri and Capacitor", "MIT / Apache-2.0", "the Windows and Android apps"],
  ["Fontsource fonts", "OFL-1.1", "the 51 fonts for editing; each licence is included"],
];

function Developer() {
  const [copied, setCopied] = useState("");
  const copy = (v: string) => {
    void navigator.clipboard?.writeText(v).then(() => { setCopied(v); showToast("Copied"); }, () => showToast("Couldn't copy. Select the text instead."));
  };
  return (
    <div className="dev">
      <section className="dev-card" aria-label="The developer">
        <div className="dev-head">
          <span className="dev-av" aria-hidden="true">{DEV.initials}</span>
          <div>
            <h2 className="dev-name">{DEV.name}</h2>
            <p className="muted">{DEV.role}</p>
            <p className="muted dev-line">{DEV.line}</p>
          </div>
        </div>
        <h3>Why I built this</h3>
        <p>{DEV.why}</p>
        <ul className="dev-links">
          {DEV.links.map((l) => (
            <li key={l.label}>
              <span className="muted">{l.label}</span>
              <code>{l.value}</code>
              <button className="btn" onClick={() => copy(l.value)}>{copied === l.value ? "Copied" : "Copy"}</button>
            </li>
          ))}
        </ul>
        {/* The Windows app lets through this exact address only: keep it the same as INSTAGRAM in src-tauri/src/lib.rs. */}
        <a className="btn dev-insta" href="https://www.instagram.com/subho.dev_86/" target="_blank" rel="noopener noreferrer">Instagram · @subho.dev_86</a>
      </section>
      <section className="dev-card" aria-label="Built with">
        <h3>Built with</h3>
        <ul className="dev-libs">
          {BUILT_WITH.map(([n, lic, what]) => <li key={n}><strong>{n}</strong> <span className="muted">· {lic} · {what}</span></li>)}
        </ul>
        <p className="muted dev-note">Free Ground is open source, so these libraries and their licences stay open too. <a href="#/licences">Read the licences</a></p>
      </section>
    </div>
  );
}

export function About() {
  return (
    <main className="about">
      <BackLink />
      <div className="about-hero">
        <img src="icons/icon-192.png" width="64" height="64" alt="" />
        <div>
          <h1>Free Ground</h1>
          <p className="muted">Free, offline tools for the documents you already have · v{VERSION}</p>
        </div>
      </div>

      <h2>Why it exists</h2>
      <p>
        Everyday file jobs are scattered everywhere: one app for PDFs, another for pictures, a website for converting,
        another to open a spreadsheet. Most online tools upload your private files to someone else's computer, rename
        them, stamp their brand on them and fill the screen with clutter.
      </p>
      <p>
        Free Ground is the simple answer: one clean toolbox that works on your own device, even with no internet.
        It is not a business. There is nothing to buy and nothing to sign up for. Success is simple: you finish your
        job quickly and your file stays yours.
      </p>

      <h2>What we promise</h2>
      <ul className="promises">
        <li><strong>Your files never leave this device.</strong> No uploads, no accounts, no cloud.</li>
        <li><strong>Nothing is collected.</strong> No tracking, no analytics, no ads.</li>
        <li><strong>Your file stays your file.</strong> We never add our name, logo or watermark, and never rename it without asking.</li>
        <li><strong>Free forever.</strong> No paywalls, no locked features, no nagging.</li>
        <li><strong>Honest.</strong> Tools that are still being built are clearly marked "beta" so you know they may break.</li>
      </ul>

      <h2>Check it yourself</h2>
      <p>
        Turn off Wi-Fi and mobile data, then use any tool: it still works. The app also blocks itself from making any
        internet connection at all, so even a mistake in our code could not send your files anywhere.
      </p>

      <h2>Who built it</h2>
      <Developer />
    </main>
  );
}

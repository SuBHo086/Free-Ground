// About Free Ground: why it exists and who built it. Plain text only, no links out, nothing loaded.
import { BackLink } from "./BackLink";
export function About() {
  return (
    <main className="about">
      <BackLink />
      <h1>About Free Ground</h1>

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
      <p>Free Ground is designed and built by <strong>SuBHo</strong>.</p>
    </main>
  );
}

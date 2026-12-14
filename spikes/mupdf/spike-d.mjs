// SPIKE D: passwords + the 200 MB single-page file. Throwaway.
import * as mupdf from "mupdf";
import fs from "node:fs";
const open = (p) => mupdf.Document.openDocument(fs.readFileSync(p), "application/pdf").asPDF();
const mb = (n) => (n / 1048576).toFixed(0) + " MB";
const tryIt = (label, fn) => { try { console.log(label, "->", fn()); } catch (e) { console.log(label, "FAILED:", String(e.message).slice(0, 120)); } };

console.log("== D1: passwords ==");
const PW = "ToolboxTest123!"; // test password from the owner's zip (synthetic file)
const enc = open("../../test-files/pdf/12_password_protected_aes256.pdf");
tryIt("needsPassword", () => enc.needsPassword());
tryIt("wrong password result", () => enc.authenticatePassword("nope"));
tryIt("right password result", () => enc.authenticatePassword(PW));
tryIt("pages after auth", () => enc.countPages());
tryIt("text after auth", () => enc.loadPage(0).toStructuredText("").asText().trim().slice(0, 60));
tryIt("save decrypted (encrypt=no)", () => { const b = enc.saveToBuffer("encrypt=no,garbage=compact"); fs.writeFileSync("out-decrypted.pdf", b.asUint8Array()); const d = mupdf.Document.openDocument(fs.readFileSync("out-decrypted.pdf"), "application/pdf"); return `needsPassword=${d.needsPassword()} pages=${d.countPages()}`; });

const plain = open("../../test-files/pdf/01_simple_letter_2_pages.pdf");
tryIt("add password (aes-256)", () => {
  const b = plain.saveToBuffer("encrypt=aes-256,user-password=open123,owner-password=own456");
  fs.writeFileSync("out-encrypted.pdf", b.asUint8Array());
  const d = mupdf.Document.openDocument(fs.readFileSync("out-encrypted.pdf"), "application/pdf");
  const before = d.needsPassword(); const bad = d.authenticatePassword("wrong"); const good = d.authenticatePassword("open123");
  return `locked=${before} wrongPw=${bad} rightPw=${good} pages=${d.countPages()}`;
});

console.log("\n== D2: 200 MB single-page file ==");
const f = "../../test-files/real/large_200mb.pdf";
const rss = () => mb(process.memoryUsage().rss);
console.log("rss at start", rss());
let t = performance.now();
const big = open(f);
console.log(`opened in ${(performance.now() - t).toFixed(0)}ms, pages=${big.countPages()}, rss ${rss()}`);
const page = big.loadPage(0);
console.log("page bounds (pt):", JSON.stringify(page.getBounds()));
let n = big.countObjects(), imgs = [];
for (let i = 1; i < n; i++) { try { const o = big.newIndirect(i); if (o.isStream() && o.get("Subtype").asName?.() === "Image") { imgs.push(`${o.get("Width").asNumber()}x${o.get("Height").asNumber()} raw=${mb(o.readRawStream().length)} filter=${o.get("Filter").toString()}`); } o.destroy(); } catch {} }
console.log("images:\n  " + imgs.join("\n  "));
for (const scale of [0.1, 0.25]) {
  t = performance.now();
  try {
    const px = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, true);
    console.log(`render @${scale}: ${px.getWidth()}x${px.getHeight()} in ${((performance.now() - t) / 1000).toFixed(1)}s rss ${rss()}`);
    if (scale === 0.1) fs.writeFileSync("render-200mb.png", px.asPNG());
    px.destroy();
  } catch (e) { console.log(`render @${scale} FAILED:`, String(e.message).slice(0, 100)); }
}
t = performance.now();
try { const b = big.saveToBuffer("garbage=compact,compress"); console.log(`light save: ${mb(b.length)} in ${((performance.now() - t) / 1000).toFixed(1)}s rss ${rss()}`); b.destroy(); } catch (e) { console.log("light save FAILED:", String(e.message).slice(0, 100)); }

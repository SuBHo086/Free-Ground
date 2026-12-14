// SPIKE A: open real files, then try find + remove + replace text. Throwaway code.
import * as mupdf from "mupdf";
import fs from "node:fs";
import path from "node:path";

const T = "../../test-files";
const open = (p) => mupdf.Document.openDocument(fs.readFileSync(p), "application/pdf");

const SKIP_A1 = true; if (!SKIP_A1) console.log("== A1: open files ==");
const files = [
  ...fs.readdirSync(`${T}/pdf`).filter((f) => f.endsWith(".pdf")).map((f) => `${T}/pdf/${f}`),
  ...["hindi_newspaper_dainik_jagran", "real_scan_adobe_scan", "newspaper_dainik_statesman", "invoice_sample", "printer_test_page_bw"].map((f) => `${T}/real/${f}.pdf`),
];
for (const f of (SKIP_A1 ? [] : files)) {
  const t0 = performance.now();
  try {
    const d = open(f);
    const pw = d.needsPassword();
    const pages = pw ? "?" : d.countPages();
    const rep = d.asPDF()?.wasRepaired?.();
    console.log(`${path.basename(f).slice(0, 48).padEnd(48)} pages=${pages} pw=${pw} repaired=${rep} ${(performance.now() - t0).toFixed(0)}ms`);
  } catch (e) {
    console.log(`${path.basename(f).slice(0, 48).padEnd(48)} ERROR ${String(e.message).slice(0, 70)}`);
  }
}

console.log("\n== A2: find / remove / replace text ==");
const src = `${T}/pdf/14_dummy_name_six_styles_2_pages.pdf`;
const doc = open(src).asPDF();
const textOf = (d) => { let s = ""; for (let i = 0; i < d.countPages(); i++) s += d.loadPage(i).toStructuredText("preserve-whitespace").asText() + "\n---\n"; return s; };
console.log("BEFORE text:\n" + textOf(doc));

const NEEDLE = "Rahul Sharma", NEW = "Amit Verma";
let hits = 0;
for (let i = 0; i < doc.countPages(); i++) {
  const page = doc.loadPage(i);
  const found = page.search(NEEDLE);
  console.log(`page ${i + 1}: ${found.length} hit(s)`);
  const rects = [];
  for (const quads of found) {
    hits++;
    const xs = quads.flatMap((q) => [q[0], q[2], q[4], q[6]]), ys = quads.flatMap((q) => [q[1], q[3], q[5], q[7]]);
    const rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    rects.push(rect);
    const r = page.createAnnotation("Redact");
    r.setQuadPoints(quads);
    r.update();
  }
  page.applyRedactions(false, mupdf.PDFPage.REDACT_IMAGE_NONE, mupdf.PDFPage.REDACT_LINE_ART_NONE, mupdf.PDFPage.REDACT_TEXT_REMOVE);
  for (const rect of rects) {
    const ft = page.createAnnotation("FreeText");
    ft.setRect(rect);
    ft.setContents(NEW);
    ft.setDefaultAppearance("Helv", Math.max(8, (rect[3] - rect[1]) * 0.8), [0, 0, 0]);
    ft.update();
  }
  page.update();
}
doc.bake(true, false);
const out = doc.saveToBuffer("garbage=compact,compress,clean");
fs.writeFileSync("out-replaced.pdf", out.asUint8Array());
console.log(`total hits=${hits}, saved ${out.length} bytes`);

const d2 = open("out-replaced.pdf").asPDF();
const after = textOf(d2);
console.log("AFTER text:\n" + after);
console.log(`still contains "${NEEDLE}": ${after.includes(NEEDLE)} | contains "${NEW}": ${after.includes(NEW)}`);
const raw = fs.readFileSync("out-replaced.pdf").toString("latin1");
console.log(`raw bytes contain "Rahul": ${raw.includes("Rahul")}`);
// render page 1 of before/after for eyeballing
for (const [name, d] of [["before", open(src)], ["after", d2]]) {
  const pix = d.loadPage(0).toPixmap(mupdf.Matrix.scale(1, 1), mupdf.ColorSpace.DeviceRGB, false, true);
  fs.writeFileSync(`render-${name}.png`, pix.asPNG());
}
console.log("rendered render-before.png / render-after.png");

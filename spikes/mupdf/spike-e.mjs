// What is taking the 200 MB? List the biggest streams. Throwaway.
import * as mupdf from "mupdf";
import fs from "node:fs";
const d = mupdf.Document.openDocument(fs.readFileSync("../../test-files/real/large_200mb.pdf"), "application/pdf").asPDF();
const rows = [];
const n = d.countObjects();
for (let i = 1; i < n; i++) {
  try {
    const o = d.newIndirect(i);
    if (o.isStream()) {
      const len = o.readRawStream().length;
      if (len > 1_000_000) rows.push({ obj: i, mb: +(len / 1048576).toFixed(1), keys: o.toString(true).slice(0, 220).replace(/\s+/g, " ") });
    }
    o.destroy();
  } catch {}
}
rows.sort((a, b) => b.mb - a.mb);
console.log("objects:", n, "| streams > 1 MB:", rows.length, "| total of those:", rows.reduce((s, r) => s + r.mb, 0).toFixed(0), "MB");
for (const r of rows.slice(0, 12)) console.log(`obj ${r.obj}: ${r.mb} MB  ${r.keys}`);

import * as mupdf from "mupdf";
import fs from "node:fs";
const d = mupdf.Document.openDocument(fs.readFileSync("../../test-files/real/large_200mb.pdf"), "application/pdf").asPDF();
for (const i of [33, 31, 23]) {
  const o = d.newIndirect(i).resolve();
  const keys = []; o.forEach((v, k) => keys.push(`${k}=${String(v.toString(true)).slice(0, 60)}`));
  console.log(`obj ${i}: ${keys.join(" | ")}`);
}
// who references obj 33?
const n = d.countObjects();
for (let i = 1; i < n; i++) { try { const o = d.newIndirect(i).resolve(); if (o.isDictionary() && !o.isStream()) { const s = o.toString(true); if (s.includes("33 0 R")) console.log(`referenced by obj ${i}: ${s.slice(0, 300)}`); } } catch {} }

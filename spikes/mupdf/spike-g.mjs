// Strip hidden app data (PieceInfo) from the 200 MB Photoshop PDF. Throwaway.
import * as mupdf from "mupdf";
import fs from "node:fs";
const d = mupdf.Document.openDocument(fs.readFileSync("../../test-files/real/large_200mb.pdf"), "application/pdf").asPDF();
const trailer = d.getTrailer ? d.getTrailer() : null;
let removed = [];
const n = d.countObjects();
for (let i = 1; i < n; i++) {
  try {
    const o = d.newIndirect(i).resolve();
    if (o.isDictionary() && !o.isStream() && !o.get("PieceInfo").isNull()) { o.delete("PieceInfo"); removed.push(i); }
  } catch {}
}
console.log("removed /PieceInfo from objects:", removed.join(","));
const b = d.saveToBuffer("garbage=compact,compress");
fs.writeFileSync("out-200mb-stripped.pdf", b.asUint8Array());
console.log(`saved: ${(b.length / 1048576).toFixed(1)} MB (was 200.2 MB)`);
const d2 = mupdf.Document.openDocument(fs.readFileSync("out-200mb-stripped.pdf"), "application/pdf");
const px = d2.loadPage(0).toPixmap(mupdf.Matrix.scale(0.4, 0.4), mupdf.ColorSpace.DeviceRGB, false, true);
fs.writeFileSync("render-200mb-stripped.png", px.asPNG());
const px0 = mupdf.Document.openDocument(fs.readFileSync("../../test-files/real/large_200mb.pdf"), "application/pdf").loadPage(0).toPixmap(mupdf.Matrix.scale(0.4, 0.4), mupdf.ColorSpace.DeviceRGB, false, true);
console.log("renders identical pixels to original:", Buffer.compare(Buffer.from(px.getPixels()), Buffer.from(px0.getPixels())) === 0);

// SPIKE C2: same as C but frees WASM objects explicitly. Throwaway.
import * as mupdf from "mupdf";
import fs from "node:fs";

const T = "../../test-files/real";
const open = (p) => mupdf.Document.openDocument(fs.readFileSync(p), "application/pdf").asPDF();
const kb = (n) => (n / 1024).toFixed(0).padStart(7) + " KB";
const free = (...xs) => { for (const x of xs) { try { x?.destroy(); } catch {} } };

function recompress(doc, { maxDim, quality }) {
  const stats = { images: 0, replaced: 0, skipped: 0, reasons: {} };
  const skip = (why) => { stats.skipped++; stats.reasons[why] = (stats.reasons[why] || 0) + 1; };
  const n = doc.countObjects();
  for (let i = 1; i < n; i++) {
    let obj, img, pix, dest, dev;
    try {
      obj = doc.newIndirect(i);
      if (!obj.isStream() || obj.get("Subtype").asName?.() !== "Image") continue;
      stats.images++;
      if (!obj.get("SMask").isNull() || !obj.get("Mask").isNull()) { skip("has mask"); continue; }
      if (obj.get("ImageMask").valueOf() === true) { skip("image mask"); continue; }
      img = doc.loadImage(obj);
      const w = img.getWidth(), h = img.getHeight();
      const oldLen = obj.readRawStream().length;
      const s = Math.min(1, maxDim / Math.max(w, h));
      const w2 = Math.max(1, Math.round(w * s)), h2 = Math.max(1, Math.round(h * s));
      pix = img.toPixmap();
      const nc = pix.getNumberOfComponents();
      if (nc !== 1 && nc !== 3) { skip(`${nc} components`); continue; }
      let out = pix;
      if (s < 1) {
        dest = new mupdf.Pixmap(nc === 1 ? mupdf.ColorSpace.DeviceGray : mupdf.ColorSpace.DeviceRGB, [0, 0, w2, h2], false);
        dest.clear(255);
        dev = new mupdf.DrawDevice(mupdf.Matrix.identity, dest);
        dev.fillImage(img, [w2, 0, 0, h2, 0, 0], 1);
        dev.close();
        out = dest;
      }
      const jpeg = out.asJPEG(quality);
      if (jpeg.length >= oldLen) { skip("not smaller"); continue; }
      obj.writeRawStream(jpeg);
      obj.put("Filter", doc.newName("DCTDecode"));
      obj.delete("DecodeParms");
      obj.put("Width", w2); obj.put("Height", h2);
      obj.put("ColorSpace", doc.newName(nc === 1 ? "DeviceGray" : "DeviceRGB"));
      obj.put("BitsPerComponent", 8);
      stats.replaced++;
    } catch (e) { skip("error: " + String(e.message).slice(0, 40)); }
    finally { free(dev, dest, pix, img, obj); }
  }
  return stats;
}

const cases = [
  ["real_scan_adobe_scan.pdf", { maxDim: 1754, quality: 60 }],
  ["hindi_newspaper_dainik_jagran.pdf", { maxDim: 1800, quality: 55 }],
  ["invoice_sample.pdf", { maxDim: 1240, quality: 60 }],
  ["newspaper_dainik_statesman.pdf", { maxDim: 1600, quality: 60 }],
];
for (const [name, opt] of cases) {
  const src = `${T}/${name}`;
  const orig = fs.statSync(src).size;
  const d2 = open(src);
  const t = performance.now();
  const st = recompress(d2, opt);
  let smart;
  try { smart = d2.saveToBuffer("garbage=compact,compress"); } catch (e) { console.log(name, "SAVE FAILED:", e.message, JSON.stringify(st)); free(d2); continue; }
  const sec = ((performance.now() - t) / 1000).toFixed(1);
  console.log(`${name}: ${kb(orig)} -> ${kb(smart.length)} (${(100 - (smart.length / orig) * 100).toFixed(0)}% smaller, ${sec}s) images=${st.images} replaced=${st.replaced} skipped=${st.skipped} ${JSON.stringify(st.reasons)}`);
  free(smart, d2);
}

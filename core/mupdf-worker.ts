/// <reference lib="webworker" />
import type * as MuPDF from "mupdf";
import { loadMupdf, pageWords } from "./mupdf";

// A long-lived worker that keeps one PDF open in MuPDF while the person edits it, so the engine loads once.
// Messages are tagged fg:2. Requests: open (bytes), words (page number from 1), close. Each reply carries the same id.

let doc: MuPDF.PDFDocument | null = null;

const close = () => { doc?.destroy(); doc = null; };

self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  if (!m || m.fg !== 2) return;
  const reply = (body: object) => self.postMessage({ fg: 2, id: m.id, ...body });
  try {
    const t0 = performance.now();
    const mupdf = await loadMupdf();
    const loadMs = Math.round(performance.now() - t0);
    if (m.op === "open") {
      close();
      const d = mupdf.Document.openDocument(m.data as Uint8Array, "application/pdf");
      if (d.needsPassword()) { d.destroy(); throw new Error("This PDF has a password. Remove it first with the Unlock tool."); }
      doc = d.asPDF();
      if (!doc) { d.destroy(); throw new Error("This file could not be opened as a PDF."); }
      reply({ ok: true, pages: doc.countPages(), loadMs });
    } else if (m.op === "words") {
      if (!doc) throw new Error("No PDF is open.");
      const page = doc.loadPage(m.page - 1);
      try { reply({ ok: true, words: pageWords(page), bounds: page.getBounds() }); } finally { page.destroy(); }
    } else if (m.op === "close") {
      close();
      reply({ ok: true });
    } else throw new Error(`Unknown request ${m.op}`);
  } catch (err) {
    reply({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};

// pdf.js, loaded only when the viewer opens (it is ~1.8 MB before compression, so it never sits in the home screen).
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { PDFDocumentProxy } from "pdfjs-dist";

export type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

export class NeedsPassword extends Error {
  constructor(public wrong: boolean) {
    super(wrong ? "That password is not right. Try again." : "This PDF is protected with a password.");
  }
}

export async function openPdf(data: Uint8Array, password?: string): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({
    data,
    password,
    useWasm: false, // plain-JS image decoders (see vite.config.ts), so no WebAssembly permission is needed
    wasmUrl: new URL("pdfjs/", document.baseURI).href,
    useSystemFonts: true, // shortcut: no bundled standard-font/CMap data yet; PDFs that do not embed fonts use system fonts
    enableXfa: false,
  });
  try {
    return await task.promise;
  } catch (e) {
    if (e instanceof Error && e.name === "PasswordException") {
      throw new NeedsPassword((e as Error & { code?: number }).code === 2);
    }
    throw new Error("This file could not be opened. It may be damaged or not a real PDF.");
  }
}

/** Pixel density for drawing pages: sharp on good phones, lighter on weak ones (less memory). */
export function renderDensity(): number {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  return Math.min(window.devicePixelRatio || 1, mem <= 2 ? 1 : 2);
}

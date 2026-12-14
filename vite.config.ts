import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { defineConfig } from "vitest/config";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Privacy guarantee: the built app may not make any network request.
// (Applied to builds only, because the dev server needs a websocket for hot reload.)
// Add 'wasm-unsafe-eval' to script-src when the first WebAssembly engine (MuPDF) is added.
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "media-src blob:", // audio and video the user opened, played from a temporary local address
  "font-src 'self'",
  "connect-src 'none'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const cspPlugin = (): Plugin => ({
  name: "free-ground-csp",
  apply: "build",
  transformIndexHtml: () => [
    { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" },
  ],
});

// Offline support. After the build, list every output file and write sw.js (from scripts/sw.template.js).
// Files over PRECACHE_MAX (WASM engines) are not downloaded up front; the worker caches them the first time they are used.
const PRECACHE_MAX = 2 * 1024 * 1024;

const swPlugin = (): Plugin => {
  let outDir = "dist";
  return {
    name: "free-ground-sw",
    apply: "build",
    configResolved: (c) => void (outDir = c.build.outDir),
    closeBundle() {
      const walk = (d: string): string[] =>
        readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
      const files = walk(outDir)
        .map((p) => relative(outDir, p).replaceAll("\\", "/"))
        .filter((f) => f !== "sw.js");
      const hash = createHash("sha256");
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)));
      const precache = ["./", ...files.filter((f) => statSync(join(outDir, f)).size <= PRECACHE_MAX).map((f) => `./${f}`)];
      const sw = readFileSync("scripts/sw.template.js", "utf8")
        .replace("__VERSION__", hash.digest("hex").slice(0, 12))
        .replace("__PRECACHE__", JSON.stringify(precache, null, 2));
      writeFileSync(join(outDir, "sw.js"), sw);
    },
  };
};

// pdf.js decodes JPEG 2000 and JBIG2 scans with WebAssembly, or with these plain-JS fallbacks.
// We use the JS fallbacks (useWasm:false): no 'wasm-unsafe-eval' and no fetch() needed, so the strict CSP stays.
// pdf.js imports them by fixed name from a folder, so they are copied as-is to /pdfjs/.
const PDFJS_FILES = ["openjpeg_nowasm_fallback.js", "jbig2_nowasm_fallback.js"];
const pdfjsFile = (f: string) => readFileSync(join("node_modules/pdfjs-dist/wasm", f));
// pdf.js's standard fonts, each as a tiny JS module holding the font as base64 (core/render.ts imports them lazily).
const FONT_PREFIX = "\0fg-font:";
const pdfjsFontsPlugin = (): Plugin => ({
  name: "free-ground-pdfjs-fonts",
  resolveId(id) {
    return id.startsWith("fg-font:") ? "\0" + id : null;
  },
  load(id) {
    if (!id.startsWith(FONT_PREFIX)) return null;
    const name = id.slice(FONT_PREFIX.length);
    if (!/^[A-Za-z-]+\.(pfb|ttf)$/.test(name)) throw new Error(`Unknown font ${name}`);
    return `export default ${JSON.stringify(readFileSync(join("node_modules/pdfjs-dist/standard_fonts", name)).toString("base64"))};`;
  },
});
const pdfjsAssetsPlugin = (): Plugin => ({
  name: "free-ground-pdfjs-assets",
  configureServer(server) {
    server.middlewares.use("/pdfjs/", (req, res, next) => {
      const f = (req.url ?? "").slice(1).split("?")[0]!;
      if (!PDFJS_FILES.includes(f)) return next();
      res.setHeader("Content-Type", "text/javascript");
      res.end(pdfjsFile(f));
    });
  },
  generateBundle() {
    for (const f of PDFJS_FILES) this.emitFile({ type: "asset", fileName: `pdfjs/${f}`, source: pdfjsFile(f) });
  },
});

export default defineConfig({
  base: "./",
  plugins: [react(), cspPlugin(), swPlugin(), pdfjsAssetsPlugin(), pdfjsFontsPlugin()], // the font loader is needed by the dev server too, not only the worker build
  // ES-module workers share the app's chunks, so each tool's code exists once and loads only when that tool runs.
  worker: { format: "es", plugins: () => [pdfjsFontsPlugin()] }, // workers are built separately: they need the font loader too
  build: { modulePreload: { polyfill: false } }, // the polyfill uses fetch(), which the CSP forbids
  test: { environment: "node", include: ["core/**/*.test.ts", "ui/**/*.test.{ts,tsx}", "tests/**/*.test.ts"] },
});

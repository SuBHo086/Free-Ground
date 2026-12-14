// Built-in pdf.js standard fonts as base64 (made by the "fg-font:" loader in vite.config.ts).
declare module "fg-font:*" {
  const base64: string;
  export default base64;
}

// The MuPDF engine, gzip-packed, as base64 (made by mupdfPlugin in vite.config.ts).
declare module "fg-mupdf-wasm" {
  const base64: string;
  export default base64;
}

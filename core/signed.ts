import type { FileInput, FileOutput } from "./types";
import { addNote } from "./batch";

const MARK = new TextEncoder().encode("/ByteRange"); // every digital signature in a PDF carries this, always uncompressed

/** Does this PDF carry a digital signature (DigiLocker, e-Sign, bank statements...)? */
export function isSigned(d: Uint8Array): boolean {
  if (d[0] !== 0x25 || d[1] !== 0x50) return false; // not "%P": not a PDF
  for (let i = d.indexOf(0x2f); i >= 0; i = d.indexOf(0x2f, i + 1)) {
    if (MARK.every((b, k) => d[i + k] === b)) return true;
  }
  return false;
}

/** Any change to a signed PDF breaks its signature. Say so, instead of handing back a file that a bank or office may refuse. */
export function warnSigned(signed: string[], outs: FileOutput[]) {
  if (!signed.length || !outs.some((o) => o.mime === "application/pdf" && !o.unchanged)) return;
  addNote(outs, `${signed.length === 1 ? `"${signed[0]}" is` : `${signed.length} of these PDFs are`} digitally signed. The new file will not count as signed, so keep the original for official use.`);
}
export const signedNames = (files: FileInput[]) => files.filter((f) => isSigned(f.data)).map((f) => f.name);

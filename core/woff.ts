import { unzlibSync } from "fflate";

/**
 * Turn a WOFF (1.0) web font back into the plain TrueType/OpenType file it was made from.
 * PDFs need the plain file; WOFF is the same tables, each one optionally zlib-compressed, plus a small header.
 */
export function woffToSfnt(woff: Uint8Array): Uint8Array {
  const v = new DataView(woff.buffer, woff.byteOffset, woff.byteLength);
  if (v.getUint32(0) !== 0x774f4646) throw new Error("Not a WOFF font"); // "wOFF"
  const flavor = v.getUint32(4), n = v.getUint16(12);
  const tables: { tag: number; checksum: number; data: Uint8Array }[] = [];
  for (let i = 0; i < n; i++) {
    const at = 44 + i * 20;
    const tag = v.getUint32(at), off = v.getUint32(at + 4), comp = v.getUint32(at + 8), orig = v.getUint32(at + 12), checksum = v.getUint32(at + 16);
    const raw = woff.subarray(off, off + comp);
    const data = comp < orig ? unzlibSync(raw) : raw;
    if (data.length !== orig) throw new Error("Damaged WOFF font");
    tables.push({ tag, checksum, data });
  }
  let pow = 1, log = 0;
  while (pow * 2 <= n) { pow *= 2; log++; }
  const pad = (x: number) => (x + 3) & ~3;
  const size = 12 + 16 * n + tables.reduce((s, t) => s + pad(t.data.length), 0);
  const out = new Uint8Array(size), o = new DataView(out.buffer);
  o.setUint32(0, flavor); o.setUint16(4, n); o.setUint16(6, pow * 16); o.setUint16(8, log); o.setUint16(10, n * 16 - pow * 16);
  let off = 12 + 16 * n;
  tables.forEach((t, i) => {
    const at = 12 + i * 16;
    o.setUint32(at, t.tag); o.setUint32(at + 4, t.checksum); o.setUint32(at + 8, off); o.setUint32(at + 12, t.data.length);
    out.set(t.data, off);
    off += pad(t.data.length);
  });
  return out;
}

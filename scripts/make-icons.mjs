// RETIRED: the app icons are now made from the real artwork (branding/icon-source.webp), see decision log 2026-12-14.
// Running this would overwrite them with the old placeholder, so it stops here.
console.error("make-icons.mjs is retired: it would overwrite the real icons.");
process.exit(1);
// Generates PLACEHOLDER app icons (terracotta square, white page). Owner will design the real icon.
// Run once: node scripts/make-icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";

const BLUE = [184, 64, 31], WHITE = [255, 255, 255];

function png(size, maskable) {
  const px = Buffer.alloc(size * size * 4);
  const r = size * 0.22; // corner radius for the normal icon
  const inRounded = (x, y) => {
    const cx = Math.min(Math.max(x, r), size - 1 - r), cy = Math.min(Math.max(y, r), size - 1 - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
  const pw = size * 0.42, ph = size * 0.54, px0 = (size - pw) / 2, py0 = (size - ph) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const solid = maskable || inRounded(x, y);
      let c = BLUE;
      const onPage = x >= px0 && x < px0 + pw && y >= py0 && y < py0 + ph;
      if (onPage) {
        c = WHITE;
        for (const k of [0.26, 0.4, 0.54]) {
          const ly = py0 + ph * k, lx = px0 + pw * 0.18;
          if (y >= ly && y < ly + size * 0.035 && x >= lx && x < lx + pw * 0.64) c = BLUE;
        }
      }
      const i = (y * size + x) * 4;
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = solid ? 255 : 0;
    }
  }
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-192.png", png(192, false));
writeFileSync("public/icons/icon-512.png", png(512, false));
writeFileSync("public/icons/icon-maskable-512.png", png(512, true));
console.log("icons written to public/icons");

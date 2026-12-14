import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanJpeg, cleanPng, cleanWebp, readOrientation, run } from "./remove-exif";

const text = (d: Uint8Array) => Buffer.from(d).toString("latin1");
const seg = (marker: number, payload: Uint8Array) => Uint8Array.from([0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 255, ...payload]);
const ascii = (s: string) => Uint8Array.from(Buffer.from(s, "latin1"));
const cat = (...p: Uint8Array[]) => Uint8Array.from(p.flatMap((x) => [...x]));

// Big-endian EXIF block: orientation 6 + a long "GPS" string that stands for private data.
const exif = (orient: number) =>
  cat(ascii("Exif\0\0"), Uint8Array.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orient, 0, 0, 0, 0, 0, 0]), ascii("GPS 28.6139N 77.2090E Pixel 8"));
const jpeg = (orient: number) =>
  cat(Uint8Array.from([0xff, 0xd8]), seg(0xe0, ascii("JFIF\0\x01\x01\0\0\x01\0\x01\0\0")), seg(0xe1, exif(orient)), seg(0xe1, ascii("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>Photoshop</x:xmpmeta>")),
    seg(0xe2, ascii("ICC_PROFILE\0\x01\x01colourdata")), seg(0xed, ascii("Photoshop 3.0 caption")), seg(0xfe, ascii("shot at home")),
    seg(0xdb, Uint8Array.from({ length: 65 }, () => 3)), seg(0xda, Uint8Array.from([1, 1, 0, 0, 63, 0])), Uint8Array.from([1, 2, 3, 0xff, 0xd9]));

describe("remove-exif", () => {
  it("JPEG: removes camera, place, comments and editing data but keeps colour profile and picture bytes", () => {
    const src = jpeg(6);
    const { data, removed } = cleanJpeg(src);
    const t = text(data);
    expect(t).not.toMatch(/GPS|Pixel|xmpmeta|Photoshop|shot at home/);
    expect(t).toContain("ICC_PROFILE");
    expect(t).toContain("JFIF");
    expect(removed).toBeGreaterThan(80);
    expect([...data.subarray(data.length - 5)]).toEqual([1, 2, 3, 0xff, 0xd9]); // picture data untouched
    expect([...data.subarray(0, 2)]).toEqual([0xff, 0xd8]);
  });
  it("JPEG: keeps the photo upright by leaving only the orientation, right after JFIF", () => {
    const { data } = cleanJpeg(jpeg(6));
    const i = text(data).indexOf("Exif");
    expect(i).toBeGreaterThan(0);
    expect(readOrientation(data.subarray(i, i + 32))).toBe(6);
    expect(data[i - 4]).toBe(0xff); // block starts with FF E1
    expect(data[i - 3]).toBe(0xe1);
    expect(cleanJpeg(jpeg(1)).data.length).toBeLessThan(data.length); // upright photo: no EXIF left at all
    expect(text(cleanJpeg(jpeg(1)).data)).not.toContain("Exif");
  });
  it("JPEG: cleaning twice changes nothing more", () => {
    const once = cleanJpeg(jpeg(3)).data;
    expect(cleanJpeg(once).data).toEqual(once);
  });
  it("PNG: drops text, EXIF and time chunks, keeps the rest", () => {
    const chunk = (type: string, body: Uint8Array) => cat(Uint8Array.from([0, 0, 0, body.length]), ascii(type), body, Uint8Array.from([0, 0, 0, 0]));
    const png = cat(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk("IHDR", new Uint8Array(13)), chunk("tEXt", ascii("Author\0Me")), chunk("eXIf", ascii("GPSDATA")), chunk("tIME", new Uint8Array(7)), chunk("IDAT", Uint8Array.from([9, 9])), chunk("IEND", new Uint8Array(0)));
    const { data } = cleanPng(png);
    expect(text(data)).not.toMatch(/tEXt|eXIf|tIME|Author|GPSDATA/);
    expect(text(data)).toMatch(/IHDR[\s\S]*IDAT[\s\S]*IEND/);
  });
  it("WebP: drops EXIF/XMP, clears their flags and fixes the size", () => {
    const le = (n: number) => Uint8Array.from([n & 255, (n >> 8) & 255, 0, 0]);
    const chunk = (type: string, body: Uint8Array) => cat(ascii(type), le(body.length), body, body.length & 1 ? Uint8Array.from([0]) : new Uint8Array(0));
    const body = cat(ascii("WEBP"), chunk("VP8X", Uint8Array.from([0x1c, 0, 0, 0, 9, 0, 0, 9, 0, 0])), chunk("VP8 ", Uint8Array.from([1, 2, 3, 4])), chunk("EXIF", ascii("GPSDATA!")), chunk("XMP ", ascii("xmpdata")));
    const webp = cat(ascii("RIFF"), le(body.length), body);
    const { data } = cleanWebp(webp);
    expect(text(data)).not.toMatch(/EXIF|XMP |GPSDATA|xmpdata/);
    expect(data[20]! & 0x0c).toBe(0);
    expect(data[20]! & 0x10).toBe(0x10); // other flags (alpha) stay
    expect(data[4]! | (data[5]! << 8)).toBe(data.length - 8);
  });
  it("tool: refuses other file types and keeps names unique", async () => {
    await expect(run([{ name: "a.txt", data: ascii("hello world!") }], {}, {})).rejects.toThrow(/not a JPG, PNG or WebP/);
    const [a, b] = await run([{ name: "p.jpeg", data: jpeg(1) }, { name: "p.jpg", data: jpeg(1) }], {}, {});
    expect([a!.name, b!.name]).toEqual(["p.jpeg", "p.jpg"]);
    expect(a!.note).toMatch(/Removed hidden data/);
  });
  const real = "test-files/images/25_dummy_gps_exif.jpg";
  it.skipIf(!existsSync(real))("real file with camera data: no EXIF left", () => {
    const src = new Uint8Array(readFileSync(real));
    expect(text(src)).toContain("Exif");
    const { data } = cleanJpeg(src);
    expect(text(data)).not.toContain("Exif");
    expect(data.length).toBeLessThan(src.length);
  });
});

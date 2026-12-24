import { DOMParser as XmlDomParser } from "@xmldom/xmldom";
import { strToU8, zipSync } from "fflate";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { openEpub, parseChapter } from "./epub";
import { openPptx } from "./pptx";
import { entries, resolvePath } from "./zipfile";

// Node has no browser XML reader: use the same kind of parser for the tests.
(globalThis as unknown as { DOMParser: unknown }).DOMParser = XmlDomParser;

const zip = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));

describe("entries", () => {
  it("refuses a small file that would unpack to more than 300 MB", () => {
    const big = new Uint8Array(45_000_000);
    const bomb = (n: number) => zipSync(Object.fromEntries(Array.from({ length: n }, (_, i) => [`word/media/${i}.png`, big])), { level: 1 });
    expect(() => entries(bomb(7), () => true)).toThrow("too big");
    expect(Object.keys(entries(bomb(2), () => true))).toHaveLength(2);
  });
});

describe("resolvePath", () => {
  it("follows .., folders, spaces and #parts", () => {
    expect(resolvePath("ppt/slides/s1.xml", "../media/a.png")).toBe("ppt/media/a.png");
    expect(resolvePath("OEBPS/content.opf", "text/ch%201.xhtml#top")).toBe("OEBPS/text/ch 1.xhtml");
    expect(resolvePath("a/b.xml", "/ppt/x.xml")).toBe("ppt/x.xml");
    expect(resolvePath("OEBPS/text/ch1.xhtml", "../images/c.jpg")).toBe("OEBPS/images/c.jpg");
  });
});

const container = `<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`;
const opf = `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>My Book</dc:title><dc:creator>A. Writer</dc:creator></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c1" href="text/ch%201.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/><item id="img" href="img/a.png" media-type="image/png"/></manifest>
<spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>`;
const nav = `<html xmlns="http://www.w3.org/1999/xhtml"><body><nav epub:type="toc" xmlns:epub="http://www.idpf.org/2007/ops"><ol><li><a href="text/ch%201.xhtml">First chapter</a></li></ol></nav></body></html>`;

describe("openEpub", () => {
  const epub = openEpub(zip({
    "mimetype": "application/epub+zip", "META-INF/container.xml": container, "OEBPS/content.opf": opf, "OEBPS/nav.xhtml": nav,
    "OEBPS/text/ch 1.xhtml": `<html xmlns="http://www.w3.org/1999/xhtml"><body><h1>One</h1><p>Hello <b>world</b></p><script>alert(1)</script><img src="../img/a.png" alt="pic"/></body></html>`,
    "OEBPS/text/ch2.xhtml": `<html><body><p>Two</p></body></html>`,
  }));
  it("reads title, author and chapters in reading order, with names from the contents page", () => {
    expect(epub.title).toBe("My Book");
    expect(epub.author).toBe("A. Writer");
    expect(epub.chapters).toEqual([{ path: "OEBPS/text/ch 1.xhtml", label: "First chapter" }, { path: "OEBPS/text/ch2.xhtml", label: "Part 2" }]);
  });
  it("reads a chapter, even from a folder name with a space", () => {
    const body = parseChapter(epub.read(epub.chapters[0]!.path)!);
    expect(body.textContent).toContain("Hello world");
  });
  it("reads a sloppy (not valid XML) chapter leniently", () => {
    const body = parseChapter(strToU8("<html><body><p>Unclosed <br> paragraph<p>Next</body></html>"));
    expect(body.textContent).toContain("Next");
  });
  it("refuses a ZIP that is not an EPUB", () => {
    expect(() => openEpub(zip({ "a.txt": "x" }))).toThrow(/not an EPUB/);
  });
  const real = "test-files/other/38_sample.epub";
  it.skipIf(!existsSync(real))("real sample EPUB opens", () => {
    const e = openEpub(new Uint8Array(readFileSync(real)));
    expect(e.chapters.length).toBeGreaterThan(0);
    expect(parseChapter(e.read(e.chapters[0]!.path)!).textContent!.trim().length).toBeGreaterThan(0);
  });
});

const NS = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"`;
const sp = (type: string, paras: string) => `<p:sp><p:nvSpPr><p:cNvPr id="1" name="x"/><p:cNvSpPr/><p:nvPr><p:ph type="${type}"/></p:nvPr></p:nvSpPr><p:txBody>${paras}</p:txBody></p:sp>`;
const para = (t: string, lvl = 0) => `<a:p><a:pPr lvl="${lvl}"/><a:r><a:t>${t}</a:t></a:r></a:p>`;
const slide1 = `<p:sld ${NS}><p:cSld><p:spTree>${sp("title", para("Big title"))}${sp("body", para("First point") + para("Sub point", 1) + `<a:p><a:r><a:t>Line</a:t></a:r><a:br/><a:r><a:t>break</a:t></a:r></a:p>`)}${sp("sldNum", para("7"))}
<p:pic><p:nvPicPr><p:cNvPr id="4" name="Pic" descr="A picture"/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/></p:blipFill></p:pic>
<p:graphicFrame><a:graphic><a:graphicData><a:tbl><a:tr><a:tc><p:txBody>${para("H1")}</p:txBody></a:tc><a:tc><p:txBody>${para("H2")}</p:txBody></a:tc></a:tr><a:tr><a:tc><p:txBody>${para("a")}</p:txBody></a:tc><a:tc><p:txBody>${para("b")}</p:txBody></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>
<p:grpSp>${sp("body", para("Inside group"))}</p:grpSp></p:spTree></p:cSld></p:sld>`;
const rel = (id: string, type: string, target: string) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`;

describe("openPptx", () => {
  const deck = zip({
    "ppt/presentation.xml": `<p:presentation ${NS}><p:sldIdLst><p:sldId id="256" r:id="rId5"/><p:sldId id="257" r:id="rId6"/></p:sldIdLst></p:presentation>`,
    "ppt/_rels/presentation.xml.rels": `<Relationships>${rel("rId5", "slide", "slides/slide1.xml")}${rel("rId6", "slide", "slides/slide2.xml")}</Relationships>`,
    "ppt/slides/slide1.xml": slide1,
    "ppt/slides/_rels/slide1.xml.rels": `<Relationships>${rel("rId2", "image", "../media/image1.png")}${rel("rId3", "notesSlide", "../notesSlides/notesSlide1.xml")}</Relationships>`,
    "ppt/slides/slide2.xml": `<p:sld ${NS}><p:cSld><p:spTree>${sp("ctrTitle", para("Second"))}</p:spTree></p:cSld></p:sld>`,
    "ppt/notesSlides/notesSlide1.xml": `<p:notes ${NS}><p:cSld><p:spTree>${sp("body", para("Say hello"))}${sp("sldNum", para("1"))}</p:spTree></p:cSld></p:notes>`,
    "ppt/media/image1.png": "PNGDATA",
  });
  const pptx = openPptx(deck);
  it("reads slides in presentation order with titles", () => {
    expect(pptx.slides.map((s) => s.title)).toEqual(["Big title", "Second"]);
  });
  it("reads text in order with levels, line breaks, groups; skips slide numbers", () => {
    const b = pptx.slides[0]!.blocks;
    const ps = b.filter((x) => x.t === "p") as { text: string; level: number }[];
    expect(ps.map((p) => p.text)).toEqual(["First point", "Sub point", "Line\nbreak", "Inside group"]);
    expect(ps[1]!.level).toBe(1);
    expect(ps.some((p) => p.text === "7")).toBe(false);
  });
  it("finds pictures, tables and notes", () => {
    const b = pptx.slides[0]!.blocks;
    expect(b.find((x) => x.t === "img")).toEqual({ t: "img", path: "ppt/media/image1.png", alt: "A picture" });
    expect(b.find((x) => x.t === "table")).toEqual({ t: "table", rows: [["H1", "H2"], ["a", "b"]] });
    expect(pptx.slides[0]!.notes).toBe("Say hello");
    expect(Buffer.from(pptx.read("ppt/media/image1.png")!).toString()).toBe("PNGDATA");
  });
  it("refuses a ZIP that is not a PPTX", () => {
    expect(() => openPptx(zip({ "a.txt": "x" }))).toThrow(/not a PPTX/);
  });
  for (const f of ["32_simple.pptx", "32_with_images.pptx"]) {
    const real = `test-files/office/${f}`;
    it.skipIf(!existsSync(real))(`real ${f} opens with text`, () => {
      const p = openPptx(new Uint8Array(readFileSync(real)));
      expect(p.slides.length).toBeGreaterThan(0);
      expect(p.slides.some((s) => s.title || s.blocks.length)).toBe(true);
    });
  }
});

import { DOMParser as XmlDomParser, XMLSerializer as XmlSerializer } from "@xmldom/xmldom";
import { strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { addParaAfter, build, deletePara, openDocx, paraText, saveDocx, setParaText, setSpacing } from "./docx";
import { openXlsx, saveXlsx, setCellValue } from "./xlsx";
import { entries, parseXml } from "./zipfile";

(globalThis as unknown as { DOMParser: unknown; XMLSerializer: unknown }).DOMParser = XmlDomParser;
(globalThis as unknown as { XMLSerializer: unknown }).XMLSerializer = XmlSerializer;

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const docXml = `<?xml version="1.0"?><w:document ${W}><w:body>
<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="40"/></w:rPr><w:t>Title</w:t></w:r></w:p>
<w:p><w:r><w:t>Hello </w:t></w:r><w:ins><w:r><w:t>new</w:t></w:r></w:ins><w:del><w:r><w:delText>gone</w:delText></w:r></w:del></w:p>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>cell</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
</w:body></w:document>`;
const docx = zipSync({ "word/document.xml": strToU8(docXml), "[Content_Types].xml": strToU8("<Types/>"), "word/media/x.png": new Uint8Array([1, 2, 3]) });

describe("Word", () => {
  it("reads looks and text, skips deleted text", () => {
    const d = openDocx(entries(docx, () => true));
    const [title, hello] = d.blocks as ReturnType<typeof build>["blocks"] as never[] as { runs: { text?: string; b?: boolean; size?: number }[]; align?: string }[];
    expect(title!.align).toBe("center");
    expect(title!.runs[0]).toMatchObject({ text: "Title", b: true, size: 20 });
    expect(hello!.runs.map((r) => r.text).join("")).toBe("Hello new");
    expect(d.blocks[2]!.t).toBe("table");
  });
  it("edits only what was touched, and the file stays complete", () => {
    const parts = entries(docx, () => true);
    const d = openDocx(parts);
    expect(setParaText(d.doc, 1, "Changed\nline two")).toBe(true);
    const at = addParaAfter(d.doc, 1, "Added");
    expect(at).toBe(2);
    expect(setSpacing(d.doc, at, { before: 12, line: 1.5 })).toBe(true);
    const out = entries(saveDocx(docx, d.doc), () => true);
    expect([...out["word/media/x.png"]!]).toEqual([1, 2, 3]); // other parts copied untouched
    const re = openDocx(out);
    const ps = re.doc.getElementsByTagNameNS("*", "p");
    expect(paraText(ps[1]!)).toBe("Changed\nline two");
    expect(paraText(ps[2]!)).toBe("Added");
    expect(re.blocks.filter((b) => b.t === "p").map((b) => (b as { before?: number }).before)[2]).toBe(12);
    expect(deletePara(re.doc, 2)).toBe(true);
    expect(build(out, re.doc).text).not.toContain("Added");
  });
  it("keeps a table cell's last paragraph", () => {
    const d = openDocx(entries(docx, () => true));
    expect(deletePara(d.doc, 2)).toBe(false);
  });
});

const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const xlsx = zipSync({
  "[Content_Types].xml": strToU8('<Types><Override PartName="/xl/calcChain.xml" ContentType="x"/></Types>'),
  "xl/workbook.xml": strToU8(`<workbook xmlns="${NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="1"/></workbook>`),
  "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="t"/><Relationship Id="rId9" Target="calcChain.xml" Type="c"/></Relationships>'),
  "xl/calcChain.xml": strToU8("<calcChain/>"),
  "xl/worksheets/sheet1.xml": strToU8(`<worksheet xmlns="${NS}"><dimension ref="A1:B2"/><sheetData><row r="1"><c r="A1"><v>5</v></c><c r="B1"><f>A1*2</f><v>10</v></c></row></sheetData></worksheet>`),
});

describe("Excel edit", () => {
  it("sets numbers and text, replaces formulas, keeps the file valid for Excel", () => {
    const parts = entries(xlsx, () => true);
    const doc = parseXml(parts["xl/worksheets/sheet1.xml"]!);
    expect(setCellValue(doc, "B1", "text & more")).toBe(true);
    expect(setCellValue(doc, "A3", "42.5")).toBe(true); // a new row
    expect(setCellValue(doc, "!!", "x")).toBe(false);
    const out = unzipSync(saveXlsx(xlsx, new Map([["xl/worksheets/sheet1.xml", doc]]), parts));
    expect(out["xl/calcChain.xml"]).toBeUndefined();
    expect(new TextDecoder().decode(out["[Content_Types].xml"])).not.toContain("calcChain");
    expect(new TextDecoder().decode(out["xl/workbook.xml"])).toContain('fullCalcOnLoad="1"');
    const wb = openXlsx(entries(zipSync(out), () => true));
    const s = wb.sheets[0]!;
    expect(s.rows[0]![1]!.v).toBe("text & more");
    expect(s.rows[2]![0]!.v).toBe("42.5");
    expect(s.rows[0]![0]!.v).toBe("5");
  });
});

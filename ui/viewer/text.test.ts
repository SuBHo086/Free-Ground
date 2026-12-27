import { describe, expect, it } from "vitest";
import { decodeText, encodeText, guessDelimiter, parseCsv, quietHtml } from "./text";

describe("encodeText", () => {
  it("keeps the Unicode mark and Windows line endings the file had, and adds neither to a file without them", () => {
    const b = (s: string) => new TextEncoder().encode(s);
    expect(encodeText("नमूना\nx\n", b("\ufeffa\r\nb"))).toEqual(b("\ufeffनमूना\r\nx\r\n"));
    expect(encodeText("a\r\nb", b("a\r\nb"))).toEqual(b("a\r\nb"));
    expect(encodeText("a\nb", b("x\ny"))).toEqual(b("a\nb"));
    expect(encodeText("hi", Uint8Array.from([0xff, 0xfe, 0x68, 0x00]))).toEqual(b("\ufeffhi"));
  });
});

describe("decodeText", () => {
  it("reads UTF-8, Hindi included, and drops a BOM-free file as is", () => {
    expect(decodeText(Uint8Array.from(Buffer.from("नमस्ते Free"))).startsWith("नमस्ते")).toBe(true);
  });
  it("reads UTF-16 with a byte-order mark", () => {
    expect(decodeText(Uint8Array.from([0xff, 0xfe, 0x68, 0x00, 0x69, 0x00]))).toBe("hi");
  });
  it("falls back to Windows-1252 for old files", () => {
    expect(decodeText(Uint8Array.from([0x63, 0x61, 0x66, 0xe9]))).toBe("café");
  });
});

describe("parseCsv", () => {
  it("handles quotes, escaped quotes and line breaks inside a cell", () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n1,"line1\nline2",3\n', ",")).toEqual([
      ["a", "b, c", 'say "hi"'],
      ["1", "line1\nline2", "3"],
    ]);
  });
  it("keeps empty cells and a last row without a line break", () => {
    expect(parseCsv("a,,c\n,,", ",")).toEqual([["a", "", "c"], ["", "", ""]]);
  });
  it("strips a BOM and reads tabs", () => {
    expect(parseCsv("\uFEFFx\ty\n1\t2", "\t")).toEqual([["x", "y"], ["1", "2"]]);
  });
  it("guesses the separator", () => {
    expect(guessDelimiter("a;b;c\n1;2;3", "x.csv")).toBe(";");
    expect(guessDelimiter("a,b\n1,2", "x.csv")).toBe(",");
    expect(guessDelimiter("a b", "x.tsv")).toBe("\t");
    expect(guessDelimiter("single", "x.csv")).toBe(",");
  });
});

describe("quietHtml", () => {
  it("leaves no tag that could contact a server, however it is written", () => {
    const page = '<LINK rel=preconnect href=//a.example>\n<link\n\trel="dns-prefetch" href=//b.example><link/rel=preconnect href=//c.example><Meta http-equiv=x-dns-prefetch-control content=on>'
      + '<style><link rel=preconnect href=//d.example></style><iframe srcdoc="&lt;link rel=preconnect href=//e.example&gt;"></iframe><A href=//f.example>go</A><map><area href=//g.example></map>';
    expect(quietHtml(page)).not.toMatch(/<(link|meta|iframe|area|a)[\s/>]/i);
  });
  it("leaves the rest of the page alone", () => {
    const page = "<h1>Links</h1><p>A <b>link</b> to <linked> &lt;link&gt;</p><style>p{color:red}</style>";
    expect(quietHtml(page)).toBe(page);
  });
});

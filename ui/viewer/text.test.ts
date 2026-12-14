import { describe, expect, it } from "vitest";
import { decodeText, guessDelimiter, parseCsv } from "./text";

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

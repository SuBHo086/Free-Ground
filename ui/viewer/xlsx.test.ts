import { DOMParser as XmlDomParser } from "@xmldom/xmldom";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { colName, formatNumber, openXlsx, parseRef } from "./xlsx";
import { entries } from "./zipfile";

(globalThis as unknown as { DOMParser: unknown }).DOMParser = XmlDomParser;

describe("column names and numbers", () => {
  it("A..Z, AA, round trip", () => {
    expect([0, 25, 26, 701, 702].map(colName)).toEqual(["A", "Z", "AA", "ZZ", "AAA"]);
    expect(parseRef("C12")).toEqual({ r: 11, c: 2 });
    expect(parseRef("AA1")).toEqual({ r: 0, c: 26 });
  });
  it("formats like Excel", () => {
    expect(formatNumber("1234.5", "#,##0.00")).toBe("1,234.50");
    expect(formatNumber("0.256", "0.0%")).toBe("25.6%");
    expect(formatNumber("45000", "dd/mm/yyyy")).toBe("15/03/2023");
    expect(formatNumber("45000.5", "yyyy-mm-dd hh:mm")).toBe("2023-03-15 12:00");
    expect(formatNumber("1500", '"₹"#,##0')).toBe("₹1,500");
    expect(formatNumber("0.1", "General")).toBe("0.1");
    expect(formatNumber("abc", "0.00")).toBe("abc");
  });
});

const f = "test-files/office/30_simple.xlsx";
describe.skipIf(!existsSync(f))("openXlsx on a real file", () => {
  it("reads sheets, cells and sizes", () => {
    const wb = openXlsx(entries(readFileSync(f), () => true));
    expect(wb.sheets.length).toBeGreaterThan(0);
    const s = wb.sheets[0]!;
    expect(s.totalRows).toBeGreaterThan(0);
    expect(s.rows.flat().some((c) => c && c.v !== "")).toBe(true);
  });
  it("merged cells and many rows", () => {
    const m = openXlsx(entries(readFileSync("test-files/office/30_merged_cells.xlsx"), () => true));
    expect(m.sheets[0]!.merges.length).toBeGreaterThan(0);
    const big = openXlsx(entries(readFileSync("test-files/office/30_large_50000_rows.xlsx"), () => true));
    expect(big.sheets[0]!.totalRows).toBeGreaterThan(2000);
    expect(big.sheets[0]!.rows.filter(Boolean).length).toBeLessThanOrEqual(2000);
  });
});

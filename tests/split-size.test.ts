import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "@cantoo/pdf-lib";
import { run as split } from "../core/tools/split-pdf";

const file = "test-files/real/invoice_sample.pdf";

// Regression: splitting used to make the parts twice the size of the original (shared resource list).
describe.skipIf(!existsSync(file))("split keeps sizes sane (real invoice, 2 pages that share pictures)", () => {
  it("the parts together are not bigger than the original", async () => {
    const data = new Uint8Array(readFileSync(file));
    const out = await split([{ name: "invoice.pdf", data }], { split: "1" }, {});
    expect(out).toHaveLength(2);
    const total = out.reduce((s, o) => s + o.data.length, 0);
    expect(total).toBeLessThan(data.length * 1.1);
    for (const o of out) expect((await PDFDocument.load(o.data)).getPageCount()).toBe(1);
  });
});

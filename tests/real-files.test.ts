// Runs only where test-files/ exists (it is gitignored: private and large).
import { PDFDocument } from "@cantoo/pdf-lib";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { run } from "../core/tools/merge-pdf";

const dir = "test-files";
const have = existsSync(`${dir}/pdf`) && existsSync(`${dir}/real`);
const load = (p: string) => ({ name: p.split("/").pop()!, data: new Uint8Array(readFileSync(`${dir}/${p}`)) });
const pagesOf = async (f: { data: Uint8Array }) => (await PDFDocument.load(f.data)).getPageCount();

describe.skipIf(!have)("merge-pdf on real files", () => {
  it("merges 6 different PDFs and the page count adds up", async () => {
    const files = [
      "pdf/01_simple_letter_2_pages.pdf",
      "pdf/10_mixed_page_sizes_and_orientations.pdf",
      "pdf/09_bookmarks_6_chapters.pdf",
      "real/invoice_sample.pdf",
      "real/printer_test_page_bw.pdf",
      "real/newspaper_dainik_statesman.pdf",
    ].map(load);
    const expected = (await Promise.all(files.map(pagesOf))).reduce((a, b) => a + b, 0);
    const out = await run(files, {}, {});
    expect(await pagesOf(out[0]!)).toBe(expected);
  }, 60_000);

  it("rejects the password-protected file with a clear message", async () => {
    await expect(
      run([load("pdf/01_simple_letter_2_pages.pdf"), load("pdf/12_password_protected_aes256.pdf")], {}, {}),
    ).rejects.toThrow(/12_password_protected_aes256\.pdf/);
  });
});

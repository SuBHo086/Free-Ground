import { describe, expect, it } from "vitest";
import { defaultNaming, outputName } from "./naming";

describe("outputName", () => {
  it("default adds the suffix, keeps the original stem", () => {
    expect(outputName("policy1.pdf", "merged.pdf", defaultNaming)).toBe("policy1_FreeGround.pdf");
  });
  it("replace keeps the exact original name", () => {
    expect(outputName("policy1.pdf", "x.pdf", { ...defaultNaming, mode: "replace" })).toBe("policy1.pdf");
  });
  it("the suffix can be removed or changed", () => {
    expect(outputName("a.pdf", "x.pdf", { ...defaultNaming, suffix: "" })).toBe("a.pdf");
    expect(outputName("a.pdf", "x.pdf", { ...defaultNaming, suffix: "_small" })).toBe("a_small.pdf");
  });
  it("custom uses the typed name; empty custom falls back to the suffix rule", () => {
    expect(outputName("a.pdf", "x.pdf", { ...defaultNaming, mode: "custom", custom: "My file" })).toBe("My file.pdf");
    expect(outputName("a.pdf", "x.pdf", { ...defaultNaming, mode: "custom", custom: "  " })).toBe("a_FreeGround.pdf");
  });
  it("takes the extension from the produced file, not the input", () => {
    expect(outputName("scan.pdf", "page.png", defaultNaming)).toBe("scan_FreeGround.png");
  });
  it("numbers multiple outputs", () => {
    expect(outputName("a.pdf", "x.pdf", defaultNaming, 1, 3)).toBe("a_FreeGround_2.pdf");
  });
  it("removes characters illegal in file names but keeps Hindi", () => {
    expect(outputName("a:b?.pdf", "x.pdf", { ...defaultNaming, suffix: "" })).toBe("a_b_.pdf");
    expect(outputName("हिंदी_फ़ाइल.pdf", "x.pdf", defaultNaming)).toBe("हिंदी_फ़ाइल_FreeGround.pdf");
  });
  it("names without an extension still work", () => {
    expect(outputName("README", "x.pdf", defaultNaming)).toBe("README_FreeGround.pdf");
  });
});

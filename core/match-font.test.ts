import { describe, expect, it } from "vitest";
import { matchFont } from "./match-font";

describe("matchFont", () => {
  it("finds the same free font when the PDF uses one", () => {
    expect(matchFont("ABCDEF+OpenSans-Bold")).toBe("open-sans");
    expect(matchFont("RobotoMono-Regular")).toBe("roboto-mono");
    expect(matchFont("Roboto-Italic")).toBe("roboto");
    expect(matchFont("PlayfairDisplay-Regular")).toBe("playfair-display");
  });
  it("falls back to the standard family by style", () => {
    expect(matchFont("TimesNewRomanPSMT")).toBe("times");
    expect(matchFont("Helvetica-Bold")).toBe("helvetica");
    expect(matchFont("ArialMT")).toBe("helvetica");
    expect(matchFont("CourierNewPSMT")).toBe("courier");
    expect(matchFont("XYZ123", { serif: true })).toBe("times");
    expect(matchFont("Calibri")).toBe("helvetica");
  });
});

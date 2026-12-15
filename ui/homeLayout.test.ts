import { describe, expect, it } from "vitest";
import { HOME_LAYOUTS, loadHomeLayout } from "./homeLayout";

describe("home layout", () => {
  it("is Standard unless the person chose otherwise, and offers exactly the three styles", () => {
    expect(loadHomeLayout()).toBe("standard"); // no stored choice (and no storage at all in this test)
    expect(HOME_LAYOUTS.map((l) => l.id)).toEqual(["long", "standard", "compact"]);
  });
});

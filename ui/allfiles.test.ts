import { describe, expect, it } from "vitest";
import { backTarget, markFromBrowse } from "./allfiles";

describe("Android Back target", () => {
  it("leaves the app from home", () => {
    expect(backTarget("")).toBeNull();
    expect(backTarget("#/")).toBeNull();
  });
  it("goes home from tools and other screens", () => {
    expect(backTarget("#/tool/merge-pdf")).toBe("#/");
    expect(backTarget("#/open")).toBe("#/");
  });
  it("returns to Browse after opening a file from it", () => {
    markFromBrowse(true);
    expect(backTarget("#/open")).toBe("#/browse");
    expect(backTarget("#/view")).toBe("#/browse");
    expect(backTarget("#/browse")).toBe("#/");
    markFromBrowse(false);
  });
});

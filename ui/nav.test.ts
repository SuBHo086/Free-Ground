import { beforeEach, describe, expect, it } from "vitest";
import { canGoBack, onNavigate, resetNav } from "./nav";

describe("back navigation", () => {
  beforeEach(() => resetNav("#/"));
  it("going forward then back returns to the page and where it was scrolled", () => {
    expect(onNavigate("#/browse", 0)).toBeNull(); // forward: Home -> Browse
    expect(canGoBack()).toBe(true);
    expect(onNavigate("#/view", 420)).toBeNull(); // forward: Browse (scrolled to 420) -> reader
    expect(onNavigate("#/browse", 0)).toBe(420); // back: Browse is shown again at 420
    expect(onNavigate("#/", 0)).toBe(0); // back to Home
    expect(canGoBack()).toBe(false);
  });
  it("the same page again (a redirect in place) adds nothing to the Back list", () => {
    onNavigate("#/browse", 0);
    expect(onNavigate("#/browse", 0)).toBeNull();
    expect(onNavigate("#/", 0)).toBe(0);
  });
  it("an empty address counts as Home", () => {
    onNavigate("#/settings", 0);
    expect(onNavigate("", 0)).toBe(0);
  });
});

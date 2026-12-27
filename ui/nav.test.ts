import { beforeEach, describe, expect, it } from "vitest";
import { addLayer, canGoBack, closeTopLayer, keepFiles, keptFiles, onNavigate, resetNav } from "./nav";

const f = (n: string) => new File([], n);
describe("back navigation", () => {
  beforeEach(resetNav);
  it("going forward then back returns to where the page was scrolled", () => {
    expect(onNavigate(undefined, 0)).toBeNull(); // Home -> Browse
    expect(canGoBack()).toBe(true);
    expect(onNavigate(undefined, 420)).toBeNull(); // Browse, scrolled to 420 -> reader
    expect(onNavigate(1, 0)).toBe(420); // Back
    expect(onNavigate(0, 0)).toBe(0); // Back to Home
    expect(canGoBack()).toBe(false);
  });
  it("a link to the page you were just on is a new page, not a step back", () => {
    onNavigate(undefined, 0); onNavigate(undefined, 50); // Home -> Browse -> reader
    expect(onNavigate(undefined, 0)).toBeNull(); // tapped Browse in the bar
    expect(onNavigate(2, 0)).toBe(0); // Back: the reader
    expect(onNavigate(1, 0)).toBe(50); // Back: Browse, where it was
  });
  it("a redirect in place adds nothing to the Back list", () => {
    onNavigate(undefined, 0);
    expect(onNavigate(1, 9)).toBeNull();
    expect(onNavigate(0, 0)).toBe(0);
  });
  it("each page finds its own files again, and pages that are gone let go of theirs", () => {
    onNavigate(undefined, 0); keepFiles([f("doc.pdf")]); // reader
    onNavigate(undefined, 0); keepFiles([f("in-tool.pdf")]); // tool
    onNavigate(1, 0);
    expect(keptFiles().map((x) => x.name)).toEqual(["doc.pdf"]);
    onNavigate(undefined, 0); // another page in the tool's place
    expect(keptFiles()).toEqual([]);
  });
  it("Back closes what is open on top of a page, newest first, then nothing is left to close", () => {
    const shut: string[] = [];
    const open = (n: string) => { const off = addLayer(() => { shut.push(n); off(); }); };
    open("editing"); open("sheet");
    expect([closeTopLayer(), closeTopLayer(), closeTopLayer()]).toEqual([true, true, false]);
    expect(shut).toEqual(["sheet", "editing"]);
  });
  it("only the latest few pages keep files, so memory does not fill up", () => {
    keepFiles([f("0")]);
    for (let i = 1; i <= 5; i++) { onNavigate(undefined, 0); keepFiles([f(String(i))]); }
    expect(onNavigate(0, 0)).toBe(0);
    expect(keptFiles()).toEqual([]);
    onNavigate(3, 0);
    expect(keptFiles()[0]!.name).toBe("3");
  });
});

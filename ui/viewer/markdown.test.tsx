import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "./markdown";

const html = (md: string) => renderToStaticMarkup(<Markdown text={md} />);

describe("Markdown (safe renderer)", () => {
  it("renders the common pieces", () => {
    const h = html("# Title\n\nSome **bold**, *soft* and `code`.\n\n- one\n- two\n\n1. a\n2. b\n\n> quoted\n\n---\n\n```\nlet x = 1;\n```");
    expect(h).toContain("<h1>Title</h1>");
    expect(h).toContain("<strong>bold</strong>");
    expect(h).toContain("<em>soft</em>");
    expect(h).toContain("<code>code</code>");
    expect(h).toContain("<ul><li>one</li><li>two</li></ul>");
    expect(h).toContain("<ol><li>a</li><li>b</li></ol>");
    expect(h).toContain("<blockquote>quoted</blockquote>");
    expect(h).toContain("<hr/>");
    expect(h).toContain("<pre><code>let x = 1;</code></pre>");
  });
  it("renders tables", () => {
    const h = html("| a | b |\n|---|---|\n| 1 | 2 |");
    expect(h).toContain("<th>a</th>");
    expect(h).toContain("<td>2</td>");
  });
  it("cannot run scripts: HTML is shown as text, bad links are not clickable", () => {
    const h = html('<script>alert(1)</script>\n\n[click](javascript:alert(1)) [ok](https://example.org) <img src=x onerror=alert(1)>');
    expect(h).not.toContain("<script");
    expect(h).not.toContain("<img");
    expect(h).not.toContain('href="javascript');
    expect(h).toContain("&lt;script&gt;");
    expect(h).toContain('href="https://example.org"');
    expect(h).toContain('rel="noopener noreferrer"');
  });
  it("shows links as text in the Windows app, where pressing one would contact the site but open nothing", () => {
    (globalThis as { __TAURI__?: unknown }).__TAURI__ = {};
    try { expect(html("[ok](https://example.org)")).toBe('<div class="md"><p><span>ok (https://example.org)</span></p></div>'); } finally { delete (globalThis as { __TAURI__?: unknown }).__TAURI__; }
  });
  it("never loads pictures (would be a network request)", () => {
    const h = html("![logo](https://tracker.example/x.png)");
    expect(h).not.toContain("<img");
    expect(h).toContain("[picture: logo]");
  });
  it("still reads links with brackets around them, closing heading marks and table rulers", () => {
    expect(html("[see [ok](https://example.org)]")).toContain('<a href="https://example.org"');
    expect(html("## Title ##")).toBe('<div class="md"><h2>Title</h2></div>');
    expect(html("# C# and F#x")).toContain("<h1>C# and F#x</h1>");
    expect(html("a | b\n:-- | --:\n1 | 2")).toContain("<td>2</td>");
    expect(html("a | b\n\nc | d")).not.toContain("<table>");
  });
  it.each([
    ["brackets", "[".repeat(500_000)], ["half links", "[](".repeat(50_000)], ["stars", "**a ".repeat(100_000)], ["marks", "_a *b `".repeat(50_000)],
    ["table spaces", "a|b\n--" + " ".repeat(500_000) + "x"], ["heading spaces", "# a" + " ".repeat(500_000) + "b"], ["heading marks", "# " + "#".repeat(500_000) + "b"],
    ["rule", "- ".repeat(250_000) + "x"], ["rule spaces", "---" + " ".repeat(500_000) + "x"],
  ])("a crafted file cannot freeze it: %s", (_, md) => {
    const t = performance.now();
    html(md);
    expect(performance.now() - t).toBeLessThan(2000);
  });
  it("does not hang on odd input", () => {
    expect(() => html("**unclosed *mixed `code\n\n|\n\n>")).not.toThrow();
  });
});

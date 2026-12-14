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
  it("never loads pictures (would be a network request)", () => {
    const h = html("![logo](https://tracker.example/x.png)");
    expect(h).not.toContain("<img");
    expect(h).toContain("[picture: logo]");
  });
  it("does not hang on odd input", () => {
    expect(() => html("**unclosed *mixed `code\n\n|\n\n>")).not.toThrow();
  });
});

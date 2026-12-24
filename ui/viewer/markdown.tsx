import type { ReactNode } from "react";
import { canOpen } from "./safehtml";

// A small, safe Markdown renderer. It builds React elements (never HTML strings), so a file cannot inject scripts.
// Supported: headings, paragraphs, bold, italic, `code`, code blocks, quotes, lists, tables, rules, links.
// Pictures are shown as their description (loading them would mean a network request, which we never make).
// shortcut: no nested lists, no footnotes, no HTML inside Markdown, upgrade if real files need them.

// Each part stops at its own opening mark or a length limit: without that, a crafted file could freeze the app.
const INLINE = /(`[^`]+`)|(\*\*[^*]+\*\*|__[^_]+__)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)|(!?\[[^[\]]*\]\([^)\s]{0,2000}\))/;

function inline(s: string, k = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = s, n = 0;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) { out.push(rest); break; }
    if (m.index) out.push(rest.slice(0, m.index));
    const tok = m[0], key = `${k}${n++}`;
    if (m[1]) out.push(<code key={key}>{tok.slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={key}>{inline(tok.slice(2, -2), key)}</strong>);
    else if (m[3]) out.push(<em key={key}>{inline(tok.slice(1, -1), key)}</em>);
    else {
      const [, bang, label, url] = /^(!?)\[([^\]]*)\]\(([^)]*)\)$/.exec(tok)!;
      if (bang) out.push(<span key={key} className="md-img">[picture: {label || "no description"}]</span>);
      else if (canOpen(url!)) out.push(<a key={key} href={url} target="_blank" rel="noopener noreferrer">{label || url}</a>);
      else out.push(<span key={key}>{label} ({url})</span>); // unsafe or relative link, or the Windows app: shown, not clickable
    }
    rest = rest.slice(m.index + tok.length);
  }
  return out;
}

const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
/** The |---|:--:| line under a table's heading. */
const isRuler = (l: string) => cells(l).every((c) => /^:?-{2,}:?$/.test(c));
/** Heading text without the closing marks in "## Title ##". */
const unhash = (s: string) => { let n = s.trimEnd().length; while (s[n - 1] === "#") n--; return s.slice(0, n).trimEnd(); };

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0, key = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const k = `b${key++}`;
    if (!line.trim()) { i++; continue; }
    const fence = /^(```|~~~)/.exec(line);
    if (fence) {
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i]!.startsWith(fence[1]!); i++) body.push(lines[i]!);
      i++;
      blocks.push(<pre key={k}><code>{body.join("\n")}</code></pre>);
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) { const Tag = `h${h[1]!.length}` as "h1"; blocks.push(<Tag key={k}>{inline(unhash(h[2]!))}</Tag>); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { blocks.push(<hr key={k} />); i++; continue; }
    if (line.startsWith(">")) {
      const q: string[] = [];
      for (; i < lines.length && lines[i]!.startsWith(">"); i++) q.push(lines[i]!.replace(/^>\s?/, ""));
      blocks.push(<blockquote key={k}>{inline(q.join(" "))}</blockquote>);
      continue;
    }
    if (line.includes("|") && isRuler(lines[i + 1] ?? "")) {
      const head = cells(line), body: string[][] = [];
      for (i += 2; i < lines.length && lines[i]!.includes("|") && lines[i]!.trim(); i++) body.push(cells(lines[i]!));
      blocks.push(
        <div key={k} className="md-table"><table><thead><tr>{head.map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead>
          <tbody>{body.map((r, j) => <tr key={j}>{r.map((c, x) => <td key={x}>{inline(c)}</td>)}</tr>)}</tbody></table></div>,
      );
      continue;
    }
    const ul = /^\s*[-*+]\s+/, ol = /^\s*\d+[.)]\s+/;
    if (ul.test(line) || ol.test(line)) {
      const ordered = ol.test(line), re = ordered ? ol : ul, items: string[] = [];
      for (; i < lines.length && re.test(lines[i]!); i++) items.push(lines[i]!.replace(re, ""));
      const L = ordered ? "ol" : "ul";
      blocks.push(<L key={k}>{items.map((t, j) => <li key={j}>{inline(t)}</li>)}</L>);
      continue;
    }
    const p: string[] = [];
    for (; i < lines.length && lines[i]!.trim() && !/^(#{1,6}\s|```|~~~|>|\s*[-*+]\s|\s*\d+[.)]\s)/.test(lines[i]!); i++) p.push(lines[i]!.trim());
    blocks.push(<p key={k}>{inline(p.join(" "))}</p>);
  }
  return <div className="md">{blocks}</div>;
}

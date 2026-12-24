import type { ReactNode } from "react";

// Documents (Word, EPUB) are never put on the page as HTML. We read them into an inert tree and draw only the tags on
// this list ourselves, so nothing inside a file can run, style the app, or load anything from the internet.

const KEEP = new Set(
  "p div section article h1 h2 h3 h4 h5 h6 ul ol li dl dt dd strong b em i u s sub sup small cite br hr table thead tbody tfoot tr th td blockquote pre code figure figcaption".split(" "),
);
const SAFE_LINK = /^(https?:|mailto:)/i;
/** May this address be a real link? Never in the Windows app: it opens no websites, yet pressing a link would still contact them. */
export const canOpen = (url: string) => SAFE_LINK.test(url) && !("__TAURI__" in globalThis);

export interface SafeOptions {
  /** Which address a picture may use, or null to leave it out. Only addresses inside the file itself are ever allowed. */
  img: (src: string) => string | null;
}

export function draw(n: Node, key: string, o: SafeOptions): ReactNode {
  if (n.nodeType === 3) return n.textContent;
  if (n.nodeType !== 1) return null;
  const el = n as Element;
  const tag = el.localName.toLowerCase();
  if (tag === "script" || tag === "style" || tag === "head" || tag === "title") return null;
  const kids = Array.from(el.childNodes).map((c, i) => draw(c, `${key}.${i}`, o));
  if (tag === "br") return <br key={key} />;
  if (tag === "hr") return <hr key={key} />;
  if (tag === "img") {
    const src = o.img(el.getAttribute("src") ?? "");
    return src ? <img key={key} className="docx-img" src={src} alt={el.getAttribute("alt") ?? ""} /> : null;
  }
  if (tag === "a") {
    const href = el.getAttribute("href") ?? "";
    return canOpen(href) ? <a key={key} href={href} target="_blank" rel="noopener noreferrer">{kids}</a> : <span key={key}>{kids}{SAFE_LINK.test(href) && ` (${href})`}</span>;
  }
  if (!KEEP.has(tag)) return <span key={key}>{kids}</span>;
  const Tag = tag as "p";
  return <Tag key={key}>{kids}</Tag>;
}

export function SafeBody({ root, img }: { root: Element; img: SafeOptions["img"] }) {
  return <div className="md docx">{Array.from(root.childNodes).map((c, i) => draw(c, `d${i}`, { img }))}</div>;
}

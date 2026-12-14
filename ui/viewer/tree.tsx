import { useState } from "react";

// A collapsible tree for JSON and XML. Children are only built when a branch is opened, so big files stay fast.
export interface TreeNode {
  label: string;
  value?: string;
  kids?: () => TreeNode[];
}

const SHOW = 500; // a branch with thousands of children shows the first 500

function Row({ node, open0 }: { node: TreeNode; open0: boolean }) {
  const [open, setOpen] = useState(open0);
  if (!node.kids) {
    return (
      <div className="tr-leaf">
        <span className="tr-k">{node.label}</span>
        {node.value !== undefined && <>: <span className="tr-v">{node.value}</span></>}
      </div>
    );
  }
  const kids = open ? node.kids() : [];
  return (
    <div>
      <button className="tr-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span aria-hidden="true">{open ? "▾" : "▸"}</span> <span className="tr-k">{node.label}</span> <span className="muted">{node.value}</span>
      </button>
      {open && (
        <div className="tr-kids">
          {kids.slice(0, SHOW).map((c, i) => <Row key={i} node={c} open0={false} />)}
          {kids.length > SHOW && <div className="muted">… and {kids.length - SHOW} more</div>}
        </div>
      )}
    </div>
  );
}

export const Tree = ({ root }: { root: TreeNode }) => <div className="tree"><Row node={root} open0 /></div>;

export function jsonNode(label: string, v: unknown): TreeNode {
  if (Array.isArray(v)) return { label, value: `[${v.length}]`, kids: () => v.map((x, i) => jsonNode(String(i), x)) };
  if (v && typeof v === "object") {
    const e = Object.entries(v);
    return { label, value: `{${e.length}}`, kids: () => e.map(([k, x]) => jsonNode(k, x)) };
  }
  return { label, value: typeof v === "string" ? JSON.stringify(v) : String(v) };
}

export function xmlNode(el: Element): TreeNode {
  const attrs = Array.from(el.attributes).slice(0, 4).map((a) => ` ${a.name}="${a.value}"`).join("");
  const label = `<${el.tagName}${attrs}>`;
  const parts = Array.from(el.childNodes).filter((n) => n.nodeType === 1 || (n.nodeType === 3 && n.textContent!.trim()));
  if (parts.length === 0) return { label };
  if (parts.length === 1 && parts[0]!.nodeType === 3) return { label, value: parts[0]!.textContent!.trim() };
  return { label, value: `(${parts.length})`, kids: () => parts.map((n) => (n.nodeType === 1 ? xmlNode(n as Element) : { label: n.textContent!.trim() })) };
}

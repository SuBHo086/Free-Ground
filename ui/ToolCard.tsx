import type { ToolMeta } from "../core/types";
import { Icon } from "./icons";
import { toolIcon } from "./looks";

export const toolHref = (t: ToolMeta) => `#/tool/${encodeURIComponent(t.id)}`;
export const Tag = ({ tool }: { tool: ToolMeta }) => (tool.status !== "stable" ? <span className={`tag tag-${tool.status}`}>{tool.status}</span> : null);

export function ToolCard({ tool, href }: { tool: ToolMeta; href?: string }) {
  return (
    <a className="card" href={href ?? toolHref(tool)}>
      <span className="ticon" aria-hidden="true"><Icon name={tool.id === "reader" ? "read" : toolIcon(tool)} /></span>
      <span>
        <span className="card-title">{tool.name} <Tag tool={tool} /></span>
        <span className="card-desc">{tool.description}</span>
      </span>
    </a>
  );
}

import type { FileOutput, ToolMeta } from "../core/types";
import { formatSize } from "./format";
import type { Notice } from "./notify";

type Done = Pick<FileOutput, "data" | "unchanged">[];
const count = (r: Done) => (r.length === 1 ? "1 file" : `${r.length} files`);
/** "12 MB → 4 MB (67% smaller)" */
function sizes(inSize: number, results: Done): string {
  const out = results.reduce((n, r) => n + r.data.length, 0);
  return `${formatSize(inSize)} → ${formatSize(out)}` + (inSize > 0 && out < inSize ? ` (${Math.max(1, Math.round((1 - out / inSize) * 100))}% smaller)` : "");
}

/** The phone or Windows notification for a finished job. No file names: it can show on a lock screen. */
export function doneNotice(tool: Pick<ToolMeta, "name" | "livePreview">, inSize: number, results: Done): Notice {
  if (results.every((r) => r.unchanged)) return { title: "Nothing to change", text: `${tool.name} · already as small as it gets` };
  return { title: results.length === 1 ? "Your file is ready" : "Your files are ready", text: `${tool.name} · ${count(results)}${tool.livePreview ? `\n${sizes(inSize, results)}` : ""}` };
}

/** The loud "it worked" line shown when a tool finishes: what happened, and for size tools how much changed. */
export function doneMessage(tool: Pick<ToolMeta, "name" | "livePreview">, inSize: number, results: Done): string {
  if (results.every((r) => r.unchanged)) return `${tool.name}: nothing to change. Your file is already as small as it gets.`;
  return `Done${tool.livePreview ? `: ${sizes(inSize, results)}` : ""}. ${count(results)} ready to save.`;
}

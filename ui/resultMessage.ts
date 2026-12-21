import type { FileOutput, ToolMeta } from "../core/types";
import { formatSize } from "./format";

/** The loud "it worked" line shown when a tool finishes: what happened, and for size tools how much changed. */
export function doneMessage(tool: Pick<ToolMeta, "name" | "livePreview">, inSize: number, results: Pick<FileOutput, "data" | "unchanged">[]): string {
  if (results.every((r) => r.unchanged)) return `${tool.name}: nothing to change. Your file is already as small as it gets.`;
  const out = results.reduce((n, r) => n + r.data.length, 0);
  const files = results.length === 1 ? "1 file" : `${results.length} files`;
  const smaller = inSize > 0 && out < inSize ? ` (${Math.max(1, Math.round((1 - out / inSize) * 100))}% smaller)` : "";
  const size = tool.livePreview ? `: ${formatSize(inSize)} → ${formatSize(out)}${smaller}` : "";
  return `Done${size}. ${files} ready to save.`;
}

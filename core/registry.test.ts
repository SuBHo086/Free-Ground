import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { allTools, getTool, searchTools, splitByStatus, tools } from "./registry";
import type { ToolMeta } from "./types";

const fake = (id: string, status: ToolMeta["status"]): ToolMeta => ({ ...tools[0]!, id, name: id, status, keywords: [] });

describe("registry", () => {
  it("every tool has a unique id, dotted extensions and a minimum of 1 file", () => {
    expect(new Set(tools.map((t) => t.id)).size).toBe(tools.length);
    for (const t of tools) {
      expect(t.accept.every((e) => e.startsWith("."))).toBe(true);
      expect(t.minFiles).toBeGreaterThanOrEqual(1);
    }
  });
  it("every registry entry has its code file core/tools/<id>.ts", () => {
    for (const t of allTools) expect(existsSync(`core/tools/${t.id}.ts`), t.id).toBe(true);
  });
  it("hidden tools (used by other screens) are findable by the worker but not listed", () => {
    expect(getTool("edit-pdf")?.hidden).toBe(true);
    expect(tools.some((t) => t.hidden)).toBe(false);
    expect(searchTools("edit").map((t) => t.id)).not.toContain("edit-pdf");
  });
  it("getTool finds by id", () => {
    expect(getTool("merge-pdf")?.name).toBe("Merge PDF");
    expect(getTool("nope")).toBeUndefined();
  });
  it("search matches name, description and keywords; every word must match", () => {
    expect(searchTools("merge").map((t) => t.id)).toContain("merge-pdf");
    expect(searchTools("COMBINE").map((t) => t.id)).toContain("merge-pdf");
    expect(searchTools("merge pdf").length).toBe(1);
    expect(searchTools("merge banana")).toEqual([]);
    expect(searchTools("  ")).toEqual(tools);
  });
  it("splits Stable from Early Access", () => {
    const { stable, early } = splitByStatus([fake("a", "stable"), fake("b", "beta"), fake("c", "alpha")]);
    expect(stable.map((t) => t.id)).toEqual(["a"]);
    expect(early.map((t) => t.id)).toEqual(["b", "c"]);
  });
});

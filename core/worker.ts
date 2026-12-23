// Runs a tool off the main thread so the UI never freezes. Loaded by run.ts.
import { getTool } from "./registry";
import { signedNames, warnSigned } from "./signed";
import type { FileInput, ToolRun } from "./types";

// Each tool file becomes its own lazy chunk, loaded only when that tool runs. Found by file name = tool id.
const loaders = import.meta.glob<{ run: ToolRun }>(["./tools/*.ts", "!./tools/*.test.ts"]);

interface Job {
  toolId: string;
  files: FileInput[];
  options: unknown;
}

// Every message we send carries `fg: 1`, so run.ts can ignore anything a library posts from this worker.
const send = (m: object, transfer: Transferable[] = []) => self.postMessage({ fg: 1, ...m }, { transfer });

self.onmessage = async (e: MessageEvent<Job>) => {
  if (!e.data || typeof e.data.toolId !== "string") return; // not ours
  try {
    const tool = getTool(e.data.toolId);
    if (!tool) throw new Error(`Unknown tool: ${e.data.toolId}`);
    const load = loaders[`./tools/${tool.id}.ts`];
    if (!load) throw new Error(`Tool code missing for ${tool.id}`);
    const { run } = await load();
    const signed = signedNames(e.data.files);
    const out = await run(e.data.files, e.data.options, {
      onProgress: (fraction) => send({ type: "progress", fraction }),
    });
    warnSigned(signed, out);
    send({ type: "done", files: out }, out.map((f) => f.data.buffer as ArrayBuffer));
  } catch (err) {
    send({ type: "error", message: err instanceof Error && err.message ? err.message : "The tool stopped unexpectedly." });
  }
};

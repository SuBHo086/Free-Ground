import type { FileInput, FileOutput } from "./types";

export interface RunHandle {
  promise: Promise<FileOutput[]>;
  cancel: () => void;
}

export class CancelledError extends Error {
  constructor() {
    super("Cancelled");
  }
}

/** Start a tool in a Web Worker. Input buffers are transferred (moved), not copied. */
export function runTool(
  toolId: string,
  files: FileInput[],
  options: unknown,
  onProgress: (fraction: number) => void,
): RunHandle {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  let rejectFn: (e: Error) => void = () => {};
  const promise = new Promise<FileOutput[]>((resolve, reject) => {
    rejectFn = reject;
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data;
      if (!m || m.fg !== 1) return; // a library inside the worker talking to itself, not our message
      if (m.type === "progress") onProgress(m.fraction);
      else if (m.type === "done") resolve(m.files);
      else reject(new Error(m.message || "The tool stopped unexpectedly."));
    };
    worker.onerror = () => reject(new Error("The tool stopped unexpectedly. The file may be too large for this device."));
  }).finally(() => worker.terminate());
  worker.postMessage({ toolId, files, options }, { transfer: files.map((f) => f.data.buffer as ArrayBuffer) });
  return { promise, cancel: () => rejectFn(new CancelledError()) };
}

import type { Word } from "./mupdf";

// The screen's side of core/mupdf-worker.ts: send a request, get a promise of the reply.

export interface MupdfClient {
  open(data: Uint8Array): Promise<{ pages: number; loadMs: number }>;
  words(page: number): Promise<{ words: Word[]; bounds: [number, number, number, number] }>;
  close(): void;
}

export function startMupdf(): MupdfClient {
  const worker = new Worker(new URL("./mupdf-worker.ts", import.meta.url), { type: "module" });
  let next = 0;
  const waiting = new Map<number, { ok: (v: never) => void; fail: (e: Error) => void }>();
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data;
    if (!m || m.fg !== 2) return;
    const w = waiting.get(m.id);
    if (!w) return;
    waiting.delete(m.id);
    if (m.ok) w.ok(m as never); else w.fail(new Error(m.error));
  };
  worker.onerror = (e) => { for (const w of waiting.values()) w.fail(new Error(e.message || "The PDF engine stopped.")); waiting.clear(); };
  const call = <T>(op: string, body: object = {}, transfer: Transferable[] = []) => new Promise<T>((ok, fail) => {
    const id = ++next;
    waiting.set(id, { ok: ok as (v: never) => void, fail });
    worker.postMessage({ fg: 2, id, op, ...body }, transfer);
  });
  return {
    open: (data) => call("open", { data }),
    words: (page) => call("words", { page }),
    close: () => { void call("close").finally(() => worker.terminate()); },
  };
}

import { useEffect, useRef, useState } from "react";
import { startMupdf, type MupdfClient } from "../core/mupdf-client";
import type { Word } from "../core/mupdf";
import { DropZone } from "./DropZone";

// Hidden check screen (#/engine-check, not linked anywhere): proves the MuPDF engine runs on this device.
// shortcut: temporary, for step 1 of word editing; remove when the "Edit words" tool replaces it.

interface Result { loadMs: number; openMs: number; pages: number; wordsMs: number; words: Word[] }

export default function EngineCheck() {
  const client = useRef<MupdfClient | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => () => client.current?.close(), []);

  const check = async (f: File) => {
    setState("busy"); setErr(""); setRes(null);
    try {
      client.current?.close();
      const c = (client.current = startMupdf());
      const data = new Uint8Array(await f.arrayBuffer());
      const t0 = performance.now();
      const { pages, loadMs } = await c.open(data);
      const openMs = Math.round(performance.now() - t0) - loadMs;
      const t1 = performance.now();
      const { words } = await c.words(1);
      setRes({ loadMs, openMs, pages, wordsMs: Math.round(performance.now() - t1), words });
      setState("done");
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setState("error"); }
  };

  return (
    <main className="narrow">
      <h1>Engine check</h1>
      <p className="lead">Opens a PDF with the MuPDF engine on this device and lists the words of page 1.</p>
      <DropZone accept={[".pdf"]} multiple={false} onFiles={(f) => f[0] && void check(f[0])} />
      {state === "busy" && <p aria-live="polite">Loading the engine…</p>}
      {err && <p className="error" role="alert">{err}</p>}
      {res && (
        <section aria-live="polite" id="engine-result">
          <p><strong>Engine works.</strong> Engine load {res.loadMs} ms · open {res.openMs} ms · {res.pages} pages · page 1 read in {res.wordsMs} ms · {res.words.length} words.</p>
          <ol className="engine-words">
            {res.words.slice(0, 40).map((w, i) => (
              <li key={i}><strong>{w.text}</strong> <span className="muted">{w.font} {w.size.toFixed(1)} pt{w.bold ? " bold" : ""}{w.italic ? " italic" : ""} {w.color} at {w.box.map((n) => Math.round(n)).join(", ")}</span></li>
            ))}
          </ol>
        </section>
      )}
    </main>
  );
}

import type { FileInput, FileOutput, ToolContext } from "./types";

/** Put a message on a result: on one that has none yet, so it reads as its own line, else after the last one's. */
export function addNote(outs: FileOutput[], text: string | undefined) {
  if (!text || !outs.length) return;
  const o = outs.find((x) => !x.note) ?? outs[outs.length - 1]!;
  o.note = o.note ? `${o.note} ${text}` : text;
}

/**
 * Do the same work on each file. In a batch, a file that fails is left out and the rest go on; the returned text names
 * it and says why. One file alone, or a batch where nothing worked, is still an error.
 */
export async function eachFile(files: FileInput[], ctx: ToolContext, work: (f: FileInput, i: number) => Promise<void> | void): Promise<string | undefined> {
  const bad: string[] = [];
  for (const [i, f] of files.entries()) {
    try {
      await work(f, i);
    } catch (e) {
      if (files.length === 1) throw e;
      const why = e instanceof Error && e.message ? e.message : "It could not be read.";
      bad.push(why.includes(f.name) ? why : `"${f.name}": ${why}`);
    }
    ctx.onProgress?.((i + 1) / files.length);
  }
  if (bad.length === files.length) throw new Error(`None of these ${files.length} files could be used. ${bad[0]}`);
  return bad.length ? `Left out ${bad.length === 1 ? "1 file" : `${bad.length} files`}. ${bad.join(" ")}` : undefined;
}

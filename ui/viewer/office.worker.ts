// Reads Word (.docx) and Excel (.xlsx) files in the background, so a big file never freezes the screen.
// Everything is read from memory; nothing is fetched or sent anywhere.
type Job = { kind: "docx" | "xlsx"; data: Uint8Array };

const send = (m: object) => self.postMessage({ fg: 1, ...m });

self.onmessage = async (e: MessageEvent<Job>) => {
  if (!e.data || (e.data.kind !== "docx" && e.data.kind !== "xlsx")) return; // not ours
  try {
    const { kind, data } = e.data;
    if (kind === "docx") {
      const mammoth = (await import("mammoth")).default;
      const buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
      const r = await mammoth.convertToHtml({ arrayBuffer: buf }); // pictures come back inside the page as data: addresses
      send({ html: r.value });
    } else {
      // The "web-worker" build of the library does not start workers of its own (we are already in one).
      const read = (await import("read-excel-file/web-worker")).default;
      send({ sheets: await read(data) });
    }
  } catch (err) {
    send({ error: err instanceof Error && err.message ? err.message : "unreadable" });
  }
};

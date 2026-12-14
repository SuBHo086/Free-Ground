import { Capacitor } from "@capacitor/core";

// Saving never uploads. "Replace original" needs the File System Access API (Chromium browsers, desktop app).

interface SaveHandle {
  createWritable: () => Promise<{ write: (d: Blob) => Promise<void>; close: () => Promise<void> }>;
}
type Picker = (o: { suggestedName: string }) => Promise<SaveHandle>;

const picker = (): Picker | undefined => (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker;

export const canReplaceInPlace = () => picker() !== undefined;

/** Returns "picked" if the user chose where to save, "downloaded" if the browser downloaded it, "cancelled" if they backed out. */
export async function saveFile(
  name: string,
  data: Uint8Array,
  mime: string,
  viaPicker: boolean,
): Promise<"picked" | "downloaded" | "cancelled"> {
  if (Capacitor.isNativePlatform()) return saveOnPhone(name, data);
  const blob = new Blob([data as Uint8Array<ArrayBuffer>], { type: mime });
  const pick = picker();
  if (viaPicker && pick) {
    try {
      const h = await pick({ suggestedName: name });
      const w = await h.createWritable();
      await w.write(blob);
      await w.close();
      return "picked";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
      throw e;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}

/** Phone app: a web view cannot download a file, so write it to the app's private cache and open the phone's Share sheet (Save to Files, WhatsApp...). */
async function saveOnPhone(name: string, data: Uint8Array): Promise<"downloaded" | "cancelled"> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
  let b64 = "";
  for (let i = 0; i < data.length; i += 0x8000) b64 += String.fromCharCode(...data.subarray(i, i + 0x8000));
  const { uri } = await Filesystem.writeFile({ path: name, data: btoa(b64), directory: Directory.Cache });
  try {
    await Share.share({ files: [uri], dialogTitle: "Save or share" });
    return "downloaded";
  } catch (e) {
    if (e instanceof Error && /cancel/i.test(e.message)) return "cancelled";
    throw e;
  }
}

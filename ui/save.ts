import { Capacitor } from "@capacitor/core";

// Saving never uploads. "Replace original" needs the File System Access API (Chromium browsers, desktop app).

interface SaveHandle {
  createWritable: () => Promise<{ write: (d: Blob) => Promise<void>; close: () => Promise<void> }>;
}
type Picker = (o: { suggestedName: string }) => Promise<SaveHandle>;

const picker = (): Picker | undefined => (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker;

/** What a cancelled save says; the changes then still count as unsaved. */
export const NOT_SAVED = "Not saved.";
export const canReplaceInPlace = () => picker() !== undefined;

/** Returns "picked" if the user chose where to save, "downloaded" if the browser downloaded it, "cancelled" if they backed out. */
export async function saveFile(
  name: string,
  data: Uint8Array,
  mime: string,
  viaPicker: boolean,
): Promise<"picked" | "downloaded" | "cancelled"> {
  if (Capacitor.isNativePlatform()) return saveOnPhone([{ name, data }]);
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

const SHARE = "share"; // our folder in the app's private cache

/**
 * Phone app: remove the copies made for earlier Share sheets. Not done right after sharing, because the app that
 * receives a file may still be reading it. Runs when the app starts and before the next save.
 */
export async function clearShared(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const { Filesystem, Directory } = await import("@capacitor/filesystem");
  await Filesystem.rmdir({ path: SHARE, directory: Directory.Cache, recursive: true }).catch(() => { /* nothing there */ });
  // Versions up to 0.1.0 left their copies loose in the cache folder.
  const old = await Filesystem.readdir({ path: "", directory: Directory.Cache }).catch(() => ({ files: [] }));
  for (const f of old.files) if (f.type === "file") await Filesystem.deleteFile({ path: f.name, directory: Directory.Cache }).catch(() => {});
}

/** Phone app: a web view cannot download files, so write them to the app's private cache and open ONE Share sheet for all of them (Save to Files, WhatsApp...). */
function saveOnPhone(files: { name: string; data: Uint8Array }[]): Promise<"downloaded" | "cancelled"> {
  // A second tap while the sheet is opening joins the first: starting again would clear the copies being shared.
  return (sharing ??= shareCopies(files).finally(() => { sharing = null; }));
}
let sharing: Promise<"downloaded" | "cancelled"> | null = null;

async function shareCopies(files: { name: string; data: Uint8Array }[]): Promise<"downloaded" | "cancelled"> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
  await clearShared();
  const uris: string[] = [];
  for (const [n, { name, data }] of files.entries()) {
    let bin = "";
    for (let i = 0; i < data.length; i += 0x8000) bin += String.fromCharCode(...data.subarray(i, i + 0x8000));
    // A folder each: two files with the same name must not overwrite one another.
    uris.push((await Filesystem.writeFile({ path: `${SHARE}/${n}/${name}`, data: btoa(bin), directory: Directory.Cache, recursive: true })).uri);
  }
  try {
    await Share.share({ files: uris, dialogTitle: "Save or share" });
    return "downloaded";
  } catch (e) {
    if (e instanceof Error && /cancel/i.test(e.message)) return "cancelled";
    throw e;
  }
}

/** Save several results. Stops at the first one the person cancels. */
export async function saveFiles(files: { name: string; data: Uint8Array; mime: string }[], viaPicker: boolean): Promise<"picked" | "downloaded" | "cancelled"> {
  if (Capacitor.isNativePlatform()) return saveOnPhone(files);
  let how: "picked" | "downloaded" | "cancelled" = "downloaded";
  for (const [i, f] of files.entries()) {
    if (i && how === "downloaded") await new Promise((r) => setTimeout(r, 250)); // Chrome silently drops downloads that start too fast (only 10 of 30 arrived)
    if ((how = await saveFile(f.name, f.data, f.mime, viaPicker)) === "cancelled") break;
  }
  return how;
}

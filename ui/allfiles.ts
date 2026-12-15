import { Capacitor, registerPlugin } from "@capacitor/core";

// Android only: browse the phone's shared storage after the user allows "All files access" once (android/.../AllFilesPlugin.java).
export interface Entry { name: string; dir: boolean; size: number; mtime: number }
export interface Doc { path: string; name: string; size: number; mtime: number }
export interface Listing { path: string; atRoot: boolean; readable: boolean; entries: Entry[] }
export interface Failure { path: string; reason: string }
export interface DeleteResult { done: string[]; failed: Failure[] }
export interface TrashItem { id: string; name: string; orig: string; size: number; deleted: number }
interface AllFilesPlugin {
  status(): Promise<{ granted: boolean; root: string }>;
  request(): Promise<void>;
  list(o: { path?: string }): Promise<Listing>;
  read(o: { path: string }): Promise<{ data: string }>;
  scan(o: { exts: string[] }): Promise<{ files: Doc[]; truncated: boolean }>;
  // Only ever called after the user picked the files and confirmed in ConfirmDelete.
  trash(o: { paths: string[] }): Promise<DeleteResult>;
  remove(o: { paths: string[] }): Promise<DeleteResult>;
  trashList(): Promise<{ items: TrashItem[] }>;
  restore(o: { ids: string[] }): Promise<DeleteResult>;
  emptyTrash(o: { ids: string[] }): Promise<DeleteResult>;
}

export const canBrowse = Capacitor.isNativePlatform();
export const allFiles = registerPlugin<AllFilesPlugin>("AllFiles");

export function base64ToBytes(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// Where a file handed to a tool came from on the phone (memory only), so "delete the original after saving" knows what to delete.
const sources = new WeakMap<File, string>();
export const rememberSource = (f: File, path: string) => void sources.set(f, path);
export const sourceOf = (f: File) => sources.get(f);

/** A short sentence about what happened to a batch of files, for the screen: "Moved 3 files to Trash. 1 could not be moved: x.pdf (why)." */
export function deleteSummary(verb: string, r: DeleteResult): string {
  const nameOf = (p: string) => p.slice(p.lastIndexOf("/") + 1);
  const n = r.done.length;
  const ok = n ? `${verb} ${n} file${n === 1 ? "" : "s"}.` : "";
  const bad = r.failed.length ? ` ${r.failed.length} could not be done: ${r.failed.map((f) => `${nameOf(f.path)} (${f.reason})`).join("; ")}` : "";
  return (ok + bad).trim() || "Nothing was changed.";
}

// Where "Back" should go after opening a file from the Browse screen (Android's Back button, see App.tsx).
let cameFromBrowse = false;
export const markFromBrowse = (v: boolean) => void (cameFromBrowse = v);
export const backTarget = (hash: string): string | null => {
  if (hash === "" || hash === "#/" || hash === "#") return null; // home: Back leaves the app
  if ((hash === "#/open" || hash === "#/view") && cameFromBrowse) return "#/browse";
  if (hash === "#/trash") return "#/browse";
  return "#/";
};

// The folder last shown, so Back from a document lands where you were (memory only, forgotten when the app closes).
export let lastFolder: string | undefined;
export const rememberFolder = (p: string) => void (lastFolder = p);

// What counts as a "document" on the Browse screen: only types Free Ground can open as a document, no pictures, music, code or archives.
export const DOC_EXTS = [".pdf", ".docx", ".xlsx", ".pptx", ".epub", ".txt", ".md", ".csv", ".json"];
/** The type tabs in Browse ("All" is added in front). Every extension above belongs to one of them. */
export const DOC_TYPES: { label: string; exts: string[] }[] = [
  { label: "PDF", exts: [".pdf"] },
  { label: "Word", exts: [".docx"] },
  { label: "Sheets", exts: [".xlsx", ".csv"] },
  { label: "Slides", exts: [".pptx"] },
  { label: "Text", exts: [".txt", ".md", ".json"] },
  { label: "eBooks", exts: [".epub"] },
];

// "By document" (a flat list of every document) or "By folder": remembered on this device.
export type BrowseMode = "docs" | "folders";
const MODE_KEY = "freeground.browsemode";
export const loadMode = (): BrowseMode => {
  try { return localStorage.getItem(MODE_KEY) === "folders" ? "folders" : "docs"; } catch { return "docs"; }
};
export const saveMode = (m: BrowseMode) => {
  try { localStorage.setItem(MODE_KEY, m); } catch { /* storage blocked: not remembered */ }
};

// The last scan, kept while the app is open so coming back from a document is instant. Refresh scans again.
export let scanCache: { files: Doc[]; truncated: boolean } | null = null;
export const setScanCache = (c: typeof scanCache) => void (scanCache = c);

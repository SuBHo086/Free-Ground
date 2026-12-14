import { Capacitor, registerPlugin } from "@capacitor/core";

// Android only: browse the phone's shared storage after the user allows "All files access" once (android/.../AllFilesPlugin.java).
export interface Entry { name: string; dir: boolean; size: number; mtime: number }
export interface Doc { path: string; name: string; size: number; mtime: number }
export interface Listing { path: string; atRoot: boolean; readable: boolean; entries: Entry[] }
interface AllFilesPlugin {
  status(): Promise<{ granted: boolean; root: string }>;
  request(): Promise<void>;
  list(o: { path?: string }): Promise<Listing>;
  read(o: { path: string }): Promise<{ data: string }>;
  scan(o: { exts: string[] }): Promise<{ files: Doc[]; truncated: boolean }>;
}

export const canBrowse = Capacitor.isNativePlatform();
export const allFiles = registerPlugin<AllFilesPlugin>("AllFiles");

export function base64ToBytes(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// Where "Back" should go after opening a file from the Browse screen (Android's Back button, see App.tsx).
let cameFromBrowse = false;
export const markFromBrowse = (v: boolean) => void (cameFromBrowse = v);
export const backTarget = (hash: string): string | null => {
  if (hash === "" || hash === "#/" || hash === "#") return null; // home: Back leaves the app
  if ((hash === "#/open" || hash === "#/view") && cameFromBrowse) return "#/browse";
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

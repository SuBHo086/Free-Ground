// Windows desktop app only (Tauri): the quick menu. Elsewhere `desktop` is undefined and nothing here runs.
import { giveFiles, givePreset } from "./handoff";
import type { Choice } from "./quickmenu";
import { extOf } from "./looks";
import { okToLeave, replaceHash } from "./nav";

interface TauriGlobal {
  core: { invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> };
  event: { listen<T>(name: string, cb: (e: { payload: T }) => void): Promise<() => void> };
  window: { getCurrentWindow(): { label: string } };
}
export const desktop = (globalThis as { __TAURI__?: TauriGlobal }).__TAURI__;
/** True in the round quick-menu window (its own window, told apart by name). */
export const isRingWindow = desktop?.window.getCurrentWindow().label === "ring";
export const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;

/** Main window: when a tool is picked in the round menu, load the picked files and open that tool. */
export function listenForQuickMenu() {
  if (!desktop) return;
  void desktop.event.listen<{ choice: Choice; files: string[] }>("open-with", async ({ payload }) => {
    if (!okToLeave()) return; // unsaved changes in the open document
    try {
      const files = await Promise.all(payload.files.map(async (path) =>
        // Bytes may arrive as an ArrayBuffer or a plain number list: Uint8Array accepts both.
        new File([new Uint8Array(await desktop.core.invoke<ArrayBuffer | number[]>("read_picked", { path }))], baseName(path))));
      giveFiles(files);
      const { tool, opts, auto, edit } = payload.choice;
      givePreset({ opts, auto, edit });
      const pdf = files.length === 1 && extOf(files[0]!.name) === ".pdf";
      const target = tool === "read" ? (pdf ? "#/view" : "#/open") : `#/tool/${encodeURIComponent(tool)}`;
      // Leave the current screen first, so the same tool opened again starts fresh with the new file.
      location.hash = "#/quick";
      setTimeout(() => replaceHash(target), 30); // in place of the blink page, so Back never lands on it
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  });
}

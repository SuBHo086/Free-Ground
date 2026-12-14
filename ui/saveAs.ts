import { outputName } from "../core/naming";
import { loadNaming } from "./prefs";
import { canReplaceInPlace, saveFile } from "./save";

/** Save a finished file the way the person chose in Settings (new copy with a suffix, or replace). Returns a message to show. */
export async function saveWithPrefs(inputName: string, data: Uint8Array, mime: string): Promise<string> {
  const prefs = loadNaming();
  const replace = prefs.mode === "replace" && canReplaceInPlace();
  const name = outputName(inputName, inputName, replace ? prefs : { ...prefs, mode: prefs.mode === "replace" ? "suffix" : prefs.mode });
  const how = await saveFile(name, data, mime, replace);
  return how === "cancelled" ? "Not saved." : how === "picked" ? `Saved as ${name}.` : `Saved as a new file named ${name} (check your Downloads folder).`;
}

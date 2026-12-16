import { giveFiles } from "./handoff";

/** Files chosen anywhere in the app: show Home with the list of tools for them. */
export function pickToHome(files: File[]) {
  if (!files.length) return;
  giveFiles(files);
  if (location.hash === "" || location.hash === "#/") window.dispatchEvent(new Event("fg-picked")); // Home is already open
  else location.hash = "#/";
}

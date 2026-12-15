import { canBrowse } from "./allfiles";

// How the tool tiles look on the home screen (Android app only). Stored on this device; the page reads it from an
// attribute on <html>, and the styles do the rest (see "Home layout" in styles.css).
export type HomeLayout = "long" | "standard" | "compact";
export const HOME_LAYOUTS: { id: HomeLayout; name: string; hint: string }[] = [
  { id: "long", name: "Long", hint: "One tile per row, with icon, name and description" },
  { id: "standard", name: "Standard", hint: "Two tiles per row, with description" },
  { id: "compact", name: "Compact", hint: "Small tiles: icon and name only" },
];
const KEY = "freeground.homelayout";

export function loadHomeLayout(): HomeLayout {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "long" || v === "compact") return v;
  } catch { /* storage blocked: the default is used */ }
  return "standard";
}

/** Put the layout on the page. Only the Android app uses it; the web and Windows apps always look as before. */
export function applyHomeLayout(l: HomeLayout = loadHomeLayout()) {
  if (!canBrowse) return;
  document.documentElement.dataset.home = l;
}

export function saveHomeLayout(l: HomeLayout) {
  try { localStorage.setItem(KEY, l); } catch { /* not remembered */ }
  applyHomeLayout(l);
}

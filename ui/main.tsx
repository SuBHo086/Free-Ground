import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import { applyTheme, initialTheme } from "./theme";
import { applyAccent, storedAccent } from "./accent";
import { canBrowse as inNativeApp } from "./allfiles";
import { clearShared } from "./save";
import { desktop, isRingWindow, listenForQuickMenu } from "./desktop";

applyAccent(storedAccent());
applyTheme(initialTheme()); // before the first paint, so the page does not flash the wrong colours

// Offline support (production builds only; the dev server must not be cached).
if ((inNativeApp || desktop) && "serviceWorker" in navigator) {
  // The phone and Windows apps already hold every file inside the app, so a cache would only keep an old version alive after an update.
  void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister()));
  void caches?.keys().then((ks) => ks.forEach((k) => void caches.delete(k)));
} else if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    /* no offline support in this browser or context; the app still works online */
  });
}

if (isRingWindow) {
  location.hash = "#/ring";
  document.documentElement.classList.add("ring-mode"); // see-through window
}
else listenForQuickMenu();

void clearShared(); // phone app: copies made for earlier Share sheets

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

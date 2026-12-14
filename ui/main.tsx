import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import { applyTheme, initialTheme } from "./theme";
import { applyAccent, storedAccent } from "./accent";

applyAccent(storedAccent());
applyTheme(initialTheme()); // before the first paint, so the page does not flash the wrong colours

// Offline support (production builds only; the dev server must not be cached).
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    /* no offline support in this browser or context; the app still works online */
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

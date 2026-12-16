// The version and date shown on the download buttons. Change these two lines whenever a new build is uploaded.
const VERSION = "0.1.0";
const UPDATED = "2026-12-16"; // year-month-day

for (const el of document.querySelectorAll("[data-version]")) el.textContent = " v" + VERSION;
const day = new Date(UPDATED + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
for (const el of document.querySelectorAll("[data-updated]")) el.textContent = "Version " + VERSION + " · updated " + day;

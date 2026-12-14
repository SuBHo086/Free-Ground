// Service worker template. vite.config.ts fills in the version and the file list below after every build.
// Rules: same-origin GET only, cache first, never contacts any other address.
// Big files (WASM engines) are not precached; they are stored the first time a tool uses them.
const CACHE = "free-ground-__VERSION__";
const PRECACHE = __PRECACHE__;

self.addEventListener("install", (e) => {
  // No skipWaiting: a new version waits until every Free Ground tab is closed, so a page never mixes old and new files.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("free-ground-") && k !== CACHE).map((k) => caches.delete(k)))),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    (async () => {
      // ignoreVary: module scripts are requested with an Origin header, and many servers answer "Vary: Origin".
      // Without this flag the cached copy would not match and offline would break.
      const hit = await caches.match(req, { ignoreSearch: true, ignoreVary: true });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
        return res;
      } catch (err) {
        if (req.mode === "navigate") {
          const home = await caches.match("./index.html");
          if (home) return home;
        }
        throw err;
      }
    })(),
  );
});

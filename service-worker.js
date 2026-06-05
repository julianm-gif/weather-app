// service-worker.js
// Offline support (CLAUDE.md §6): cache-first for the app shell, network-first for
// Open-Meteo data (with a cached fallback), and the shell as an offline navigation
// fallback. Bump CACHE_VERSION on every deploy to invalidate old caches.

const CACHE_VERSION = "wx-v2";
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const DATA_CACHE = `${CACHE_VERSION}-data`;

const WEATHER_ICONS = [
  "clear-day", "clear-night", "partly-cloudy-day", "partly-cloudy-night", "overcast-day",
  "overcast-night", "fog-day", "fog-night", "partly-cloudy-day-drizzle", "partly-cloudy-night-drizzle",
  "drizzle", "sleet", "partly-cloudy-day-rain", "partly-cloudy-night-rain", "rain",
  "partly-cloudy-day-snow", "partly-cloudy-night-snow", "snow", "thunderstorms-day", "thunderstorms-night",
  "thunderstorms-day-rain", "thunderstorms-night-rain", "sunrise", "sunset", "humidity",
  "raindrop", "barometer", "uv-index", "windsock", "compass", "thermometer",
].map((n) => `assets/weather/${n}.svg`);

const SHELL_ASSETS = [
  "./", "index.html", "manifest.json", "css/styles.css",
  "js/app.js", "js/config.js", "js/api.js", "js/wmo.js", "js/location.js", "js/state.js",
  "js/theme.js", "js/format.js",
  "js/ui/render.js", "js/ui/current.js", "js/ui/hourly.js", "js/ui/tempCurve.js", "js/ui/daily.js",
  "js/ui/precip.js", "js/ui/locations.js", "js/ui/search.js", "js/ui/about.js", "js/ui/states.js",
  "js/ui/helpers.js", "js/ui/chart.js", "js/ui/detail.js", "js/ui/radar.js",
  "assets/vendor/leaflet/leaflet.js", "assets/vendor/leaflet/leaflet.css",
  "assets/icons/icon-192.png", "assets/icons/icon-512.png", "assets/icons/icon-180.png",
  "assets/icons/maskable-512.png",
  ...WEATHER_ICONS,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await cache.addAll(SHELL_ASSETS);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !k.startsWith(CACHE_VERSION)).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // App document: network-first so deploys are picked up, shell fallback when offline.
  if (req.mode === "navigate") {
    event.respondWith(navigationHandler(req));
    return;
  }
  // Open-Meteo data: network-first, fall back to the last cached response.
  if (url.hostname.endsWith("open-meteo.com")) {
    event.respondWith(networkFirst(req));
    return;
  }
  // Same-origin static assets: cache-first.
  if (url.origin === self.location.origin) {
    event.respondWith(cacheFirst(req));
  }
});

async function navigationHandler(req) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    return await fetch(req);
  } catch {
    return (await cache.match("index.html")) || (await cache.match("./")) || Response.error();
  }
}

async function networkFirst(req) {
  const cache = await caches.open(DATA_CACHE);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const cached = await cache.match(req);
    if (cached) return cached;
    return new Response(JSON.stringify({ error: true, reason: "You are offline" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return Response.error();
  }
}

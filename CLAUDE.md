# CLAUDE.md — Weather Web App (iPhone PWA)

This file is the standing project context. Read it at the start of every session.

## 1. What we are building

A simple but polished **web** weather app, in English, with a modern, visually
appealing design. It runs in the browser and is installed on the user's iPhone via
Safari's "Add to Home Screen" so it behaves like a native app (full screen, own
icon, works offline). Feature scope is loosely modelled on the WetterOnline app,
trimmed to a focused v1. The signature differentiator is good handling of
**precipitation** ("is it going to rain in the next hour?") plus a clean,
animated, glanceable UI.

Single private user, one device (an iPhone). Not a commercial product. This means:
optimise entirely for the **iPhone Safari** viewport — don't waste effort on
desktop layouts, hover states, or wide breakpoints. A clean single-column mobile
layout is the whole job.

## 2. Tech stack & hard constraints

- **Vanilla HTML + CSS + JavaScript (ES modules). No framework, no build step.**
  Rationale: it's developed on Windows with Claude Code, must run on an iPhone,
  and stays maintainable by one person. A build toolchain (React/Vite/etc.) buys
  little here and adds friction. If we ever outgrow this, React + Vite is an easy
  later migration — but not now.
- **No npm dependencies for app logic.** The only third-party asset we pull in is
  an animated weather-icon set (see §5); vendor it locally so the app works offline.
- **No API keys** — the data source needs none (see §3).
- **Installable PWA:** `manifest.json` + a service worker + the Apple-specific
  meta tags (see §6).
- **Hosting:** a free static host with HTTPS (GitHub Pages, Netlify, or Cloudflare
  Pages). HTTPS is mandatory — browser Geolocation and service workers only work
  in a secure context. `localhost` also counts as secure for local dev.
- **Persistence:** `localStorage` for saved locations and the last cached weather
  response. (This is a real self-hosted web app, so localStorage is the correct,
  available choice.)

## 3. Data source — Open-Meteo

Free, no key, no sign-up, **CORS-enabled** (so it can be called directly from
browser JS). Non-commercial use up to 10,000 calls/day. Data is CC BY 4.0, so
**attribution is required** — show "Weather data by Open-Meteo.com" on an
About/Settings screen.

Endpoints (always set `timezone=auto`):

- **Forecast:** `https://api.open-meteo.com/v1/forecast`
  - `current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,cloud_cover`
  - `hourly=temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,is_day`
  - `daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,sunrise,sunset,uv_index_max,wind_speed_10m_max`
  - `minutely_15=precipitation` (drives the "rain in the next hour" nowcast)
  - `forecast_days` up to 16 (surface up to 14 to mirror WetterOnline's trend)
- **Geocoding (city search):**
  `https://geocoding-api.open-meteo.com/v1/search?name={query}&count=10&language=en&format=json`
- **Air Quality (pollen — Phase 2 only):**
  `https://air-quality-api.open-meteo.com/v1/air-quality`
  (`hourly=alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,ragweed_pollen,european_aqi`)

Conditions come back as **WMO weather codes (0–99)**. Maintain a single mapping
table (code → human-readable label → icon → day/night variant). Don't invent
codes; map documented ones and have a sensible fallback.

Geolocation comes from the **browser Geolocation API**
(`navigator.geolocation.getCurrentPosition`), not a native API. It requires HTTPS
and the user's permission — handle the denied/unavailable cases gracefully and
fall back to a saved or default location.

Network hygiene:
- Cache the last successful response per location in localStorage; render it
  instantly on launch, then refresh in the background.
- Debounce the geocoding search input (~300 ms).
- Always handle loading / error / empty states explicitly.
- Render times in the **location's** timezone (from the API), not the device's.

## 4. Feature scope

### Phase 1 — build this now

1. **Current conditions:** temperature, feels-like, condition (icon + text),
   today's hi/lo, wind (speed + direction + gusts), humidity, precipitation,
   UV index, pressure, sunrise/sunset.
2. **Hourly forecast:** horizontally scrollable strip, next 24–48 h, each hour
   showing condition icon, temperature, and precipitation probability.
3. **Daily forecast:** up to 14 days — weekday, condition icon, hi/lo,
   precipitation probability. A compact temperature-range bar per day is a nice touch.
4. **Precipitation focus (the WetterOnline-flavoured differentiator):** using
   `minutely_15` precipitation, show a short "next rain" readout — e.g.
   "Rain starting in ~20 min" / "No rain in the next 2 h" — plus a small bar strip.
5. **Locations:**
   - Current location via the Geolocation API (handle permission denial).
   - Search any city via the geocoding endpoint.
   - Save/favourite locations and switch between them (horizontal swipe/paging,
     Apple-Weather style, with page dots).
   - Persist saved locations in localStorage.
6. **PWA + polish:** installable to the iPhone home screen, runs full screen,
   pull-to-refresh, light haptics where available, full Dark Mode (default to it),
   safe-area handling for the notch/Dynamic Island/home indicator, graceful
   error/empty states, an About screen with the required Open-Meteo attribution,
   and offline display of the last cached data.

### Phase 2 — later, only after Phase 1 is solid

Keep the structure ready for these but do **not** build them yet:
- **RegenRadar / WetterRadar:** a map with an animated precipitation overlay.
  On the web this is straightforward — Leaflet + RainViewer free tiles is the
  standard path (easier here than on native).
- **Severe weather warnings** (DWD source; Open-Meteo doesn't serve these).
- **Pollen** detail (Open-Meteo Air Quality API).
- **Push notifications** (limited but possible on modern iOS PWAs).
- **German localisation** (architect strings for localisation from the start).

## 5. Design principles

Target an Apple-Weather-meets-WetterOnline feel: calm, glanceable, alive — built
for one thumb on an iPhone.

- **Dynamic background:** a CSS gradient keyed to the current `weather_code` and
  `is_day` (clear day → bright blue; clear night → deep indigo; rain → muted
  blue-grey; etc.). Transition smoothly when the selected location changes.
- **Animated weather icons:** vendor an open-source animated SVG set locally —
  Meteocons by Bas Milius (MIT, github.com/basmilius/weather-icons) is the
  recommended choice. Map WMO codes to its day/night variants.
- **Temperature curve:** hand-built inline **SVG** for the hourly temperature
  line (and precipitation bars) — no charting library, the data is simple.
- **Material cards:** rounded cards over the gradient using `backdrop-filter:
  blur(...)` (supported in iOS Safari), generous spacing, large legible type,
  clear hierarchy.
- **Mobile-first interaction:** big touch targets, momentum scrolling, no reliance
  on hover, no fixed pixel widths — use the full viewport. Respect
  `prefers-reduced-motion`.
- Centralise colours, gradients, spacing, and the WMO→icon mapping in one small
  theme/config module so the look is consistent and easy to tune.

## 6. PWA / iPhone specifics

- **`manifest.json`:** `name`, `short_name`, `display: "standalone"`,
  `background_color`, `theme_color`, and a set of `icons` (include 192px and 512px,
  plus a maskable icon).
- **Apple meta tags in `index.html`** (iOS still relies on these):
  - `<meta name="apple-mobile-web-app-capable" content="yes">`
    (and the modern `<meta name="mobile-web-app-capable" content="yes">`)
  - `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`
  - `<link rel="apple-touch-icon" href="...">` (180×180)
- **Viewport / safe areas:**
  `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`
  and pad the layout with `env(safe-area-inset-top/bottom/left/right)` so content
  clears the Dynamic Island and home indicator (especially with
  `black-translucent`).
- **Service worker:** cache the app shell (HTML/CSS/JS/icons) for offline launch,
  and serve the last cached API response when offline. Use a simple
  cache-first-for-shell, network-first-for-data strategy. Bump a cache version
  constant on each deploy.
- **Install flow:** there's no install button on iOS Safari — the user adds it via
  the Share sheet → "Add to Home Screen". Include a one-line hint somewhere (e.g.
  the About screen) explaining this.
- Note: iOS may evict PWA storage if the app is unused for a long time; acceptable
  for a cache, just re-fetch on next launch.

## 7. Suggested project structure

```
weather-app/
  index.html
  manifest.json
  service-worker.js
  css/
    styles.css
  js/
    app.js            // entry: wires everything, handles routing/paging
    api.js            // Open-Meteo forecast + geocoding fetchers, caching
    location.js       // Geolocation + saved-location management (localStorage)
    wmo.js            // WMO code -> label + icon + day/night mapping
    ui/               // render functions/components per section
    theme.js          // gradients, colours, spacing
  assets/
    icons/            // app icons (manifest + apple-touch-icon)
    weather/          // vendored Meteocons SVGs
```

## 8. Coding standards

- Modern JS (ES modules, `async/await`, `fetch`). No callbacks-only patterns,
  no global mutable soup — keep state in a small explicit store.
- Every data load has explicit loading / error / empty handling in the UI.
- Format numbers/dates with `Intl.NumberFormat` / `Intl.DateTimeFormat`.
  Default units °C / km/h / mm, but make units a single central setting.
- Keep render functions small and composable. Separate data, state, and view.
- Comment the *why*, not the *what*. Keep it lean.
- No secrets in the repo (there are none here anyway).

## 9. Running it on the iPhone

- **Local dev (Windows):** serve the folder over `localhost` (e.g. a static server
  or VS Code Live Server). localhost is a secure context, so geolocation and the
  service worker work there.
- **On the iPhone:** deploy to a free HTTPS static host (GitHub Pages, Netlify, or
  Cloudflare Pages), open the URL in Safari, then Share → Add to Home Screen.
  Testing on the phone uses the deployed HTTPS URL (LAN/local IP won't give a
  secure context for geolocation without extra setup).

## 10. Important notes / pitfalls

- Open-Meteo's free tier is non-commercial; this stays a personal app.
- Geolocation and service workers need HTTPS (or localhost) — never expect them to
  work from a plain `file://` open or a bare LAN IP.
- Use `viewport-fit=cover` + safe-area insets, or the UI will collide with the
  Dynamic Island / home indicator in standalone mode.
- When in doubt about scope, finish Phase 1 cleanly before starting Phase 2.

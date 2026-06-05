// ui/radar.js — the interactive rain radar (Phase 2). A Leaflet map centred on the
// active location with a "you are here" marker, a RainViewer precipitation overlay,
// and a time slider (+ play) over the available range (~2 h past → ~30 min nowcast,
// the free RainViewer window), defaulting to "now". Leaflet is vendored locally and
// lazy-loaded on first open.
//
// Fluency: every frame's tile layer is preloaded once, then playback just flips layer
// opacity (no per-frame layer churn). Zoom: radar tiles upscale past their native zoom
// (maxNativeZoom) so the overlay stays visible when you zoom in.

const LEAFLET_JS = "assets/vendor/leaflet/leaflet.js";
const LEAFLET_CSS = "assets/vendor/leaflet/leaflet.css";
const RAINVIEWER = "https://api.rainviewer.com/public/weather-maps.json";
const CARTO_DARK = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
const CARTO_LIGHT = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";

const TILE_SIZE = 256; // RainViewer's reliable tile grid (512 mis-indexes under Leaflet)
const RADAR_NATIVE_ZOOM = 12; // RainViewer native; upsampled beyond this
const MAP_MAX_ZOOM = 14; // allow zooming past native (radar upsamples, base stays crisp)
const RADAR_OPACITY = 0.8;
const FRAME_MS = 500;

let leafletPromise = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve();
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = LEAFLET_CSS;
    document.head.appendChild(css);
    const js = document.createElement("script");
    js.src = LEAFLET_JS;
    js.onload = () => resolve();
    js.onerror = () => reject(new Error("Leaflet failed to load"));
    document.head.appendChild(js);
  });
  return leafletPromise;
}

export function createRadar(container, { getMode } = {}) {
  const mapEl = container.querySelector("#radar-map");
  const slider = container.querySelector("#radar-slider");
  const timeLabel = container.querySelector("#radar-time");
  const playBtn = container.querySelector("#radar-play");

  let map = null;
  let baseLayer = null;
  let marker = null;
  let frames = [];
  let frameLayers = [];
  let idx = 0;
  let nowIndex = 0;
  let timer = null;

  const tileUrl = (f) => `${f.host}${f.path}/${TILE_SIZE}/{z}/{x}/{y}/2/1_1.png`;

  function setTimeText(f) {
    const d = new Date(f.time * 1000);
    const clock = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    const mins = Math.round((f.time * 1000 - Date.now()) / 60000);
    const rel = Math.abs(mins) <= 2 ? "now" : mins > 0 ? `+${mins} min` : `${mins} min`;
    timeLabel.textContent = `${clock} · ${rel}`;
  }

  // Flip opacity only — layers are already on the map, so this is instant/smooth.
  // Guards undefined slots: frames preload in the background after the first paint.
  function showFrame(i) {
    if (!frames.length) return;
    idx = (i + frames.length) % frames.length;
    frameLayers.forEach((layer, j) => layer && layer.setOpacity(j === idx ? RADAR_OPACITY : 0));
    slider.value = String(idx);
    setTimeText(frames[idx]);
  }

  const makeLayer = (f) =>
    window.L.tileLayer(tileUrl(f), {
      tileSize: TILE_SIZE,
      opacity: 0,
      zIndex: 10,
      maxNativeZoom: RADAR_NATIVE_ZOOM,
      maxZoom: MAP_MAX_ZOOM,
    });

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
      playBtn.textContent = "▶";
    }
  }
  function play() {
    if (timer) {
      stop();
      return;
    }
    if (!frames.length) return;
    playBtn.textContent = "⏸";
    timer = setInterval(() => showFrame(idx + 1), FRAME_MS);
  }

  function clearFrameLayers() {
    for (const layer of frameLayers) if (map.hasLayer(layer)) map.removeLayer(layer);
    frameLayers = [];
  }

  async function loadFrames() {
    timeLabel.textContent = "Loading…";
    let data;
    try {
      data = await (await fetch(RAINVIEWER)).json();
    } catch {
      timeLabel.textContent = "Radar unavailable";
      return;
    }
    const host = data.host;
    const past = (data.radar?.past || []).map((f) => ({ ...f, host }));
    const now = (data.radar?.nowcast || []).map((f) => ({ ...f, host }));
    frames = [...past, ...now];
    if (!frames.length) {
      timeLabel.textContent = "No radar data";
      return;
    }
    nowIndex = Math.max(0, past.length - 1); // latest observed frame ≈ now

    clearFrameLayers();
    frameLayers = new Array(frames.length);
    slider.min = "0";
    slider.max = String(frames.length - 1);

    // Paint the current frame first (fast), then preload the rest for smooth playback.
    frameLayers[nowIndex] = makeLayer(frames[nowIndex]).addTo(map);
    showFrame(nowIndex);
    setTimeout(() => {
      frames.forEach((f, j) => {
        if (!frameLayers[j]) frameLayers[j] = makeLayer(f).addTo(map);
      });
    }, 200);
  }

  async function open(loc) {
    container.hidden = false;
    try {
      await loadLeaflet();
    } catch {
      timeLabel.textContent = "Map failed to load";
      return;
    }
    const L = window.L;
    const url = getMode?.() === "light" ? CARTO_LIGHT : CARTO_DARK;
    if (!map) {
      map = L.map(mapEl, {
        zoomControl: false,
        attributionControl: true,
        minZoom: 3,
        maxZoom: MAP_MAX_ZOOM,
      }).setView([loc.latitude, loc.longitude], 8);
      baseLayer = L.tileLayer(url, {
        subdomains: "abcd",
        maxZoom: MAP_MAX_ZOOM,
        attribution: "&copy; OpenStreetMap, &copy; CARTO · Radar &copy; RainViewer",
      }).addTo(map);
      marker = L.circleMarker([loc.latitude, loc.longitude], {
        radius: 7,
        color: "#fff",
        weight: 2,
        fillColor: "#3a8dff",
        fillOpacity: 1,
      }).addTo(map);
    } else {
      baseLayer.setUrl(url);
      marker.setLatLng([loc.latitude, loc.longitude]);
      map.setView([loc.latitude, loc.longitude], Math.max(map.getZoom() || 8, 8));
    }
    setTimeout(() => map.invalidateSize(), 80); // container just became visible
    await loadFrames();
  }

  function close() {
    stop();
    container.hidden = true;
  }

  slider.addEventListener("input", () => {
    stop();
    showFrame(+slider.value);
  });
  playBtn.addEventListener("click", play);

  return { open, close };
}

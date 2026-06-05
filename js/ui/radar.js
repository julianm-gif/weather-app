// ui/radar.js — the interactive rain radar (Phase 2). A Leaflet map centred on the
// active location with a "you are here" marker, a RainViewer precipitation overlay,
// and a time slider (+ play) to scrub past→nowcast frames. Leaflet is vendored locally
// and lazy-loaded on first open so it costs nothing until used.

const LEAFLET_JS = "assets/vendor/leaflet/leaflet.js";
const LEAFLET_CSS = "assets/vendor/leaflet/leaflet.css";
const RAINVIEWER = "https://api.rainviewer.com/public/weather-maps.json";
const CARTO_DARK = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
const CARTO_LIGHT = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
const FRAME_MS = 700; // playback speed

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
  let radarLayer = null;
  let frames = [];
  let idx = 0;
  let timer = null;

  const tileUrl = (f) => `${f.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`;

  function setTimeText(f) {
    const d = new Date(f.time * 1000);
    const clock = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    const mins = Math.round((f.time * 1000 - Date.now()) / 60000);
    const rel = Math.abs(mins) <= 2 ? "now" : mins > 0 ? `+${mins} min` : `${mins} min`;
    timeLabel.textContent = `${clock} · ${rel}`;
  }

  function showFrame(i) {
    if (!frames.length) return;
    idx = (i + frames.length) % frames.length;
    const f = frames[idx];
    const next = window.L.tileLayer(tileUrl(f), { opacity: 0, zIndex: 10, tileSize: 256 });
    next.addTo(map);
    const reveal = () => {
      next.setOpacity(0.75);
      if (radarLayer && radarLayer !== next) {
        const old = radarLayer;
        map.removeLayer(old);
      }
      radarLayer = next;
    };
    next.once("load", reveal);
    setTimeout(reveal, 800); // fallback if 'load' is slow/misses
    slider.value = String(idx);
    setTimeText(f);
  }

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
    playBtn.textContent = "⏸";
    timer = setInterval(() => showFrame(idx + 1), FRAME_MS);
  }

  async function loadFrames() {
    timeLabel.textContent = "Loading…";
    try {
      const data = await (await fetch(RAINVIEWER)).json();
      const host = data.host;
      const past = (data.radar?.past || []).map((f) => ({ ...f, host }));
      const now = (data.radar?.nowcast || []).map((f) => ({ ...f, host }));
      frames = [...past, ...now];
      if (!frames.length) {
        timeLabel.textContent = "No radar data";
        return;
      }
      slider.max = String(frames.length - 1);
      showFrame(Math.max(0, past.length - 1)); // start at the latest observed frame
    } catch {
      timeLabel.textContent = "Radar unavailable";
    }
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
      map = L.map(mapEl, { zoomControl: false, attributionControl: true }).setView([loc.latitude, loc.longitude], 7);
      baseLayer = L.tileLayer(url, {
        subdomains: "abcd",
        maxZoom: 12,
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
      map.setView([loc.latitude, loc.longitude], map.getZoom() || 7);
    }
    setTimeout(() => map.invalidateSize(), 80); // the container just became visible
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

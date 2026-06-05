// app.js — entry point. Bootstraps the store, reconciles the DOM to state, owns the
// swipe pager + page-dots, the search/about sheets, and the fetch lifecycle
// (cache-first render, then network refresh). Everything flows: state → reconcile → DOM.

import {
  hydrate, getState, subscribe, getEntry,
  setActive, setStatus, setData, setError, setUnits, setTheme, upsertLocation, removeLocation,
} from "./state.js";
import { resolveCurrentLocation } from "./location.js";
import { fetchForecast, readCache } from "./api.js";
import { DEFAULT_LOCATION, LIMITS, STORAGE } from "./config.js";
import { isSameLocalDay } from "./format.js";
import { applyTheme, effectiveMode } from "./theme.js";
import { renderPageInner } from "./ui/render.js";
import { dotsMarkup, createPageEl } from "./ui/locations.js";
import { initSearch } from "./ui/search.js";
import { initAbout } from "./ui/about.js";
import { metricDetailHTML, dayDetailHTML } from "./ui/detail.js";
import { createRadar } from "./ui/radar.js";

const pager = document.getElementById("pager");
const dotsEl = document.getElementById("dots");
const searchSheet = document.getElementById("search-sheet");
const aboutSheet = document.getElementById("about-sheet");
const detailSheet = document.getElementById("detail-sheet");
const alertBanner = document.getElementById("alert-banner");

const pageEls = new Map(); // location id -> <section class="page">
let suppressScroll = false; // true while we programmatically set scrollLeft
let scrollTimer = null;

// --- data lifecycle -----------------------------------------------------
// Cache-first: show any cached copy instantly, then refresh from the network.
async function refresh(loc) {
  if (!loc) return;
  if (!getEntry(loc.id).data) {
    const cached = readCache(loc.id);
    if (cached) setData(loc.id, cached.data, { fromCache: true });
    else setStatus(loc.id, "loading");
  }
  try {
    const data = await fetchForecast(loc);
    setData(loc.id, data, { fromCache: false });
  } catch (err) {
    // Keep showing cached data if we have it; only surface an error on a cold page.
    if (!getEntry(loc.id).data) setError(loc.id, err);
  }
}

function refreshAll() {
  for (const loc of getState().locations) refresh(loc);
}

// --- reconcile state -> DOM --------------------------------------------
const unitSig = (u) => `${u.temperature}-${u.wind}-${u.precipitation}`;

function reconcile(state) {
  const ids = new Set(state.locations.map((l) => l.id));
  for (const [id, el] of [...pageEls]) {
    if (!ids.has(id)) {
      el.remove();
      pageEls.delete(id);
    }
  }

  state.locations.forEach((loc, idx) => {
    let el = pageEls.get(loc.id);
    if (!el) {
      el = createPageEl(loc.id);
      pageEls.set(loc.id, el);
    }
    if (pager.children[idx] !== el) pager.insertBefore(el, pager.children[idx] || null);

    const entry = getEntry(loc.id);
    const sig = `${entry.status}|${entry.fetchedAt || 0}|${entry.fromCache ? 1 : 0}|${unitSig(state.units)}|${loc.name}`;
    if (el.dataset.sig !== sig) {
      const keepTop = el.scrollTop; // preserve vertical scroll across a content swap
      el.innerHTML = renderPageInner(loc, entry);
      el.dataset.sig = sig;
      el.scrollTop = keepTop;
    }
  });

  dotsEl.innerHTML = dotsMarkup(state.locations, state.activeId);
  applyActiveTheme(state);
  updateAlert(state);
  syncScroll(state);
}

function applyActiveTheme(state) {
  const loc = state.locations.find((l) => l.id === state.activeId);
  const current = loc && getEntry(loc.id).data?.current;
  if (current) applyTheme(current.weatherCode, current.isDay);
}

function syncScroll(state) {
  const idx = state.locations.findIndex((l) => l.id === state.activeId);
  if (idx < 0) return;
  const target = idx * pager.clientWidth;
  if (Math.abs(pager.scrollLeft - target) > 4) {
    suppressScroll = true;
    pager.scrollLeft = target;
    // release after the scroll settles (two frames is enough for the snap)
    requestAnimationFrame(() => requestAnimationFrame(() => (suppressScroll = false)));
  }
}

// --- pager swipe -> active selection -----------------------------------
pager.addEventListener(
  "scroll",
  () => {
    if (suppressScroll) return;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      const idx = Math.round(pager.scrollLeft / (pager.clientWidth || 1));
      const loc = getState().locations[idx];
      if (loc && loc.id !== getState().activeId) setActive(loc.id);
    }, 120);
  },
  { passive: true },
);

dotsEl.addEventListener("click", (e) => {
  const dot = e.target.closest("[data-loc]");
  if (dot) setActive(dot.dataset.loc);
});

// retry button inside a cold error page
pager.addEventListener("click", (e) => {
  if (!e.target.closest('[data-action="retry"]')) return;
  const pageEl = e.target.closest(".page");
  const loc = getState().locations.find((l) => l.id === pageEl?.dataset.loc);
  if (loc) refresh(loc);
});

// --- detail sheet (tap a day / a metric) -------------------------------
function activeData() {
  const loc = getState().locations.find((l) => l.id === getState().activeId);
  return loc ? getEntry(loc.id).data : null;
}
function openDetail(html) {
  if (!html) return;
  detailSheet.innerHTML = html;
  void detailSheet.offsetHeight; // commit the initial translateY so the slide-up animates
  detailSheet.classList.add("open");
}
function closeDetail() {
  detailSheet.classList.remove("open");
}

pager.addEventListener("click", (e) => {
  const dayEl = e.target.closest("[data-day-index]");
  if (dayEl) {
    const data = activeData();
    if (!data) return;
    const day = data.daily[+dayEl.dataset.dayIndex];
    if (!day) return;
    const tz = data.meta.timezone;
    const dayHours = data.hourly.filter((h) => isSameLocalDay(h.time, day.date, tz));
    openDetail(dayDetailHTML(day, dayHours, tz));
    return;
  }
  const metricEl = e.target.closest("[data-metric]");
  if (metricEl) {
    const data = activeData();
    if (!data) return;
    const hrs = data.hourly.slice(data.hourlyNowIndex, data.hourlyNowIndex + LIMITS.detailHours);
    openDetail(metricDetailHTML(metricEl.dataset.metric, hrs, data.meta.timezone));
  }
});

detailSheet.addEventListener("click", (e) => {
  if (e.target === detailSheet || e.target.closest('[data-action="close-detail"]')) closeDetail();
});

// --- in-app rain alert banner ------------------------------------------
let dismissedAlertSig = null;
function updateAlert(state) {
  const loc = state.locations.find((l) => l.id === state.activeId);
  const alert = loc ? getEntry(loc.id).data?.nextRain?.alert : null;
  const sig = loc && alert?.active ? `${loc.id}|${alert.message}` : null;
  if (!sig || sig === dismissedAlertSig) {
    alertBanner.hidden = true;
    alertBanner.classList.remove("show");
    return;
  }
  alertBanner.dataset.level = alert.level;
  alertBanner.querySelector(".alert-text").textContent = alert.message;
  alertBanner._sig = sig;
  if (alertBanner.hidden) {
    alertBanner.hidden = false;
    void alertBanner.offsetHeight; // reflow so the reveal transitions
  }
  alertBanner.classList.add("show");
}
alertBanner.querySelector(".alert-close").addEventListener("click", () => {
  dismissedAlertSig = alertBanner._sig;
  alertBanner.hidden = true;
  alertBanner.classList.remove("show");
});

// Refresh the active location when the app returns to the foreground, so the rain
// alert reflects the latest minutely data (the in-app stand-in for background push).
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  const loc = getState().locations.find((l) => l.id === getState().activeId);
  if (loc) refresh(loc);
});

// --- first-run disclaimer ----------------------------------------------
const disclaimerEl = document.getElementById("disclaimer");
function maybeShowDisclaimer() {
  try {
    if (!localStorage.getItem(STORAGE.disclaimerAck)) disclaimerEl.hidden = false;
  } catch {
    /* ignore */
  }
}
disclaimerEl.addEventListener("click", (e) => {
  if (!e.target.closest('[data-action="ack-disclaimer"]')) return;
  try {
    localStorage.setItem(STORAGE.disclaimerAck, "1");
  } catch {
    /* ignore */
  }
  disclaimerEl.hidden = true;
});

// --- rain radar --------------------------------------------------------
const radarEl = document.getElementById("radar");
const radar = createRadar(radarEl, { getMode: effectiveMode });
function openRadar() {
  const loc = getState().locations.find((l) => l.id === getState().activeId);
  if (loc) radar.open({ latitude: loc.latitude, longitude: loc.longitude });
}
pager.addEventListener("click", (e) => {
  if (e.target.closest('[data-action="open-radar"]')) openRadar();
});
alertBanner.querySelector(".alert-radar").addEventListener("click", openRadar);
radarEl.addEventListener("click", (e) => {
  if (e.target.closest('[data-action="close-radar"]')) radar.close();
});

// --- sheets -------------------------------------------------------------
function openSheet(sheet) {
  sheet.classList.add("open");
}
function closeSheet(sheet) {
  sheet.classList.remove("open");
}

const searchCtl = initSearch(searchSheet, {
  onPick(place) {
    const saved = upsertLocation(place, { activate: true });
    refresh(saved);
    closeSheet(searchSheet);
  },
});

const aboutCtl = initAbout(aboutSheet, {
  onUnitsChange(partial) {
    setUnits(partial);
    refreshAll(); // values are unit-baked by the API, so re-fetch everything
  },
  onThemeChange: setTheme,
  onRemoveLocation: removeLocation,
  getSnapshot: () => ({ units: getState().units, theme: getState().theme, locations: getState().locations }),
});

document.getElementById("btn-search").addEventListener("click", () => {
  searchCtl.reset();
  openSheet(searchSheet);
  searchCtl.focus();
});
document.getElementById("btn-about").addEventListener("click", () => {
  aboutCtl.render();
  openSheet(aboutSheet);
});
searchSheet.addEventListener("click", (e) => {
  if (e.target === searchSheet || e.target.closest('[data-action="close-search"]')) closeSheet(searchSheet);
});
aboutSheet.addEventListener("click", (e) => {
  if (e.target === aboutSheet || e.target.closest('[data-action="close-about"]')) closeSheet(aboutSheet);
});

window.addEventListener("resize", () => syncScroll(getState()));

// --- pull-to-refresh ----------------------------------------------------
// Custom PTR: when the active page is scrolled to the top and the user drags down,
// show a spinner; past the threshold on release, refetch the active location.
const ptrEl = document.getElementById("ptr");
const PTR_THRESHOLD = 60; // px of damped pull to trigger
const PTR_MAX = 90;
let ptrStartY = null;
let ptrDist = 0;
let ptrActivePulling = false;

const activePage = () => pageEls.get(getState().activeId);
const haptic = () => {
  try {
    navigator.vibrate?.(8); // Android only; a no-op on iOS, harmless
  } catch {
    /* ignore */
  }
};

function resetPtr() {
  ptrEl.classList.remove("spinning");
  ptrEl.style.transform = "translateX(-50%) translateY(0)";
  ptrEl.style.opacity = "0";
  ptrDist = 0;
  ptrActivePulling = false;
}

pager.addEventListener(
  "touchstart",
  (e) => {
    const page = activePage();
    ptrStartY = page && page.scrollTop <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null;
  },
  { passive: true },
);

pager.addEventListener(
  "touchmove",
  (e) => {
    if (ptrStartY == null) return;
    const page = activePage();
    const dy = e.touches[0].clientY - ptrStartY;
    if (dy > 0 && page && page.scrollTop <= 0) {
      ptrActivePulling = true;
      ptrDist = Math.min(PTR_MAX, dy * 0.5);
      ptrEl.style.transform = `translateX(-50%) translateY(${ptrDist}px)`;
      ptrEl.style.opacity = String(Math.min(1, ptrDist / PTR_THRESHOLD));
      if (e.cancelable) e.preventDefault(); // suppress the page's own rubber-band
    }
  },
  { passive: false },
);

pager.addEventListener("touchend", () => {
  if (ptrStartY == null) return;
  const trigger = ptrActivePulling && ptrDist >= PTR_THRESHOLD;
  ptrStartY = null;
  if (!trigger) {
    resetPtr();
    return;
  }
  haptic();
  ptrEl.classList.add("spinning");
  ptrEl.style.transform = "translateX(-50%) translateY(46px)";
  ptrEl.style.opacity = "1";
  const loc = getState().locations.find((l) => l.id === getState().activeId);
  Promise.resolve(refresh(loc)).finally(() => setTimeout(resetPtr, 450));
});

// --- service worker -----------------------------------------------------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("service-worker.js")
      .catch((err) => console.info("Service worker registration failed:", err));
  });
}

// --- boot ---------------------------------------------------------------
function boot() {
  hydrate();
  const firstRun = getState().locations.length === 0;
  if (firstRun) upsertLocation(DEFAULT_LOCATION, { activate: true }); // instant first paint

  subscribe(reconcile);
  reconcile(getState());
  maybeShowDisclaimer();
  refreshAll();

  // Try the device location; on first run make it the active page and drop the
  // seeded fallback. On a denial/timeout we simply keep what we have.
  resolveCurrentLocation()
    .then((loc) => {
      if (firstRun) {
        setActive(loc.id);
        if (getState().locations.some((l) => l.id === DEFAULT_LOCATION.id)) removeLocation(DEFAULT_LOCATION.id);
      }
      refresh(loc);
    })
    .catch((err) => console.info("Geolocation unavailable:", err?.code || err?.message));
}

boot();

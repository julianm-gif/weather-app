// state.js
// The small central store (CLAUDE.md §8): one explicit state object, subscribe/notify,
// and a set of mutators that are the *only* way to change state. It also owns
// persistence of the durable slices (units, saved locations, active selection) in
// localStorage, and the locations CRUD. Per-location forecast *data* is cached
// separately by api.js; here we just hold the live status/data per location id.
//
// format.js holds the active units for formatting/requests; it is kept in sync from
// here (this store is the source of truth) so neither module has to import the other
// in a cycle.

import { DEFAULT_UNITS, DEFAULT_THEME, STORAGE } from "./config.js";
import { setUnits as syncFormatUnits } from "./format.js";
import { setThemeMode as syncThemeMode } from "./theme.js";

// --- shape --------------------------------------------------------------
const idleEntry = () => ({ status: "idle", data: null, error: null, fetchedAt: null, fromCache: false });

function createInitialState() {
  return {
    units: { ...DEFAULT_UNITS },
    theme: DEFAULT_THEME, // "system" | "light" | "dark"
    locations: [], // ordered: [{ id, name, admin1, country, latitude, longitude, timezone, isCurrent }]
    activeId: null, // id of the location currently shown (stable across reorders)
    byId: {}, // id -> { status, data, error, fetchedAt, fromCache }
    ui: { searchOpen: false, aboutOpen: false },
  };
}

let state = createInitialState();
const listeners = new Set();

// --- persistence helpers ------------------------------------------------
const readJSON = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
};
const writeJSON = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable/full — non-fatal */
  }
};
const persistUnits = () => writeJSON(STORAGE.units, state.units);
const persistLocations = () => writeJSON(STORAGE.locations, state.locations);
const persistActive = () => writeJSON(STORAGE.activeId, state.activeId);

// --- subscribe / notify -------------------------------------------------
export function getState() {
  return state; // treat as read-only; mutate only via the exported mutators
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  for (const fn of listeners) fn(state);
}

// --- hydrate from localStorage -----------------------------------------
export function hydrate() {
  const savedUnits = readJSON(STORAGE.units, null);
  if (savedUnits) state.units = { ...DEFAULT_UNITS, ...savedUnits };
  syncFormatUnits(state.units); // keep the formatter's active units aligned

  state.theme = readJSON(STORAGE.theme, DEFAULT_THEME);
  syncThemeMode(state.theme); // apply the theme mode to the document

  const savedLocations = readJSON(STORAGE.locations, []);
  state.locations = Array.isArray(savedLocations) ? savedLocations : [];

  state.activeId = readJSON(STORAGE.activeId, null);
  if (!state.locations.some((l) => l.id === state.activeId)) {
    state.activeId = state.locations[0]?.id ?? null;
  }

  for (const l of state.locations) state.byId[l.id] ??= idleEntry();
  return state;
}

// --- units --------------------------------------------------------------
// NOTE: forecast values are unit-baked by the API request, so after changing units
// the caller (app.js) must refetch each location to get values in the new unit.
export function setUnits(partial) {
  state.units = { ...state.units, ...partial };
  syncFormatUnits(state.units);
  persistUnits();
  notify();
}

// Theme mode: persist + apply immediately (no refetch needed).
export function setTheme(mode) {
  state.theme = mode;
  writeJSON(STORAGE.theme, mode);
  syncThemeMode(mode);
  notify();
}

// --- locations CRUD -----------------------------------------------------
function ensureEntry(id) {
  state.byId[id] ??= idleEntry();
}

// Insert or update a location. `front` pins it at index 0 (used for current
// location); `activate` selects it.
export function upsertLocation(loc, { front = false, activate = false } = {}) {
  const idx = state.locations.findIndex((l) => l.id === loc.id);
  if (idx === -1) {
    state.locations = front ? [loc, ...state.locations] : [...state.locations, loc];
    ensureEntry(loc.id);
  } else {
    const next = [...state.locations];
    next[idx] = { ...next[idx], ...loc };
    state.locations = next;
  }
  persistLocations();
  if (activate) {
    state.activeId = loc.id;
    persistActive();
  }
  notify();
  return loc;
}

export function removeLocation(id) {
  const idx = state.locations.findIndex((l) => l.id === id);
  if (idx === -1) return;
  state.locations = state.locations.filter((l) => l.id !== id);
  delete state.byId[id];
  try {
    localStorage.removeItem(STORAGE.cachePrefix + id); // drop its cached forecast too
  } catch {
    /* non-fatal */
  }
  if (state.activeId === id) {
    state.activeId = state.locations[Math.max(0, idx - 1)]?.id ?? null;
    persistActive();
  }
  persistLocations();
  notify();
}

// Reorder (e.g. drag in the manage-locations view). Clamps to bounds.
export function moveLocation(id, toIndex) {
  const from = state.locations.findIndex((l) => l.id === id);
  if (from === -1) return;
  const next = [...state.locations];
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(toIndex, next.length)), 0, item);
  state.locations = next;
  persistLocations();
  notify();
}

export function setActive(id) {
  if (state.activeId === id || !state.locations.some((l) => l.id === id)) return;
  state.activeId = id;
  persistActive();
  notify();
}

// --- per-location fetch status/data ------------------------------------
export function setStatus(id, status) {
  ensureEntry(id);
  state.byId[id] = { ...state.byId[id], status };
  notify();
}

export function setData(id, data, { fromCache = false } = {}) {
  ensureEntry(id);
  state.byId[id] = {
    status: "ready",
    data,
    error: null,
    fetchedAt: data?.meta?.fetchedAt ?? Date.now(),
    fromCache,
  };
  notify();
}

export function setError(id, error) {
  ensureEntry(id);
  state.byId[id] = { ...state.byId[id], status: "error", error };
  notify();
}

// --- ui flags -----------------------------------------------------------
export function setUI(patch) {
  state.ui = { ...state.ui, ...patch };
  notify();
}

// --- selectors ----------------------------------------------------------
export function getActiveLocation() {
  return state.locations.find((l) => l.id === state.activeId) ?? null;
}

export function getEntry(id) {
  return state.byId[id] ?? idleEntry();
}

export function activeIndex() {
  return state.locations.findIndex((l) => l.id === state.activeId);
}

// location.js
// The device side of "where am I?": the browser Geolocation API wrapped with typed
// errors (so the UI can handle permission-denied / unavailable / timeout distinctly),
// and the flow that registers the resolved position in the store. Saved-location
// persistence and CRUD live in state.js — re-exported here so callers have one tidy
// locations API. (CLAUDE.md §3, §4)

import { upsertLocation, removeLocation, setActive, getActiveLocation } from "./state.js";

// One stable id for "this device's position" so its cache key and list slot persist.
const CURRENT_ID = "current";

export const GeoErrorCode = {
  UNSUPPORTED: "unsupported", // no Geolocation API (or insecure context)
  DENIED: "denied", // user blocked the permission
  UNAVAILABLE: "unavailable", // position could not be determined
  TIMEOUT: "timeout", // took too long
};

export class GeoError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "GeoError";
    this.code = code;
  }
}

export function isGeolocationSupported() {
  return typeof navigator !== "undefined" && "geolocation" in navigator;
}

function makeCurrentLocation(coords) {
  // Round to ~1 km: stabilises the cache key against GPS jitter and avoids storing a
  // needlessly precise coordinate. Open-Meteo's resolution is coarser than this anyway.
  const round = (n) => Math.round(n * 100) / 100;
  return {
    id: CURRENT_ID,
    name: "Current location",
    admin1: "",
    country: "",
    latitude: round(coords.latitude),
    longitude: round(coords.longitude),
    timezone: "auto", // real zone comes back in the forecast meta
    isCurrent: true,
  };
}

function mapPositionError(err) {
  switch (err?.code) {
    case 1:
      return new GeoError(GeoErrorCode.DENIED, "Location permission was denied");
    case 2:
      return new GeoError(GeoErrorCode.UNAVAILABLE, "Your location is currently unavailable");
    case 3:
      return new GeoError(GeoErrorCode.TIMEOUT, "Timed out while getting your location");
    default:
      return new GeoError(GeoErrorCode.UNAVAILABLE, "Couldn't get your location");
  }
}

// Resolve the device position. Rejects with a GeoError the caller can branch on.
export function getCurrentLocation({ timeout = 10000, maximumAge = 5 * 60 * 1000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!isGeolocationSupported()) {
      reject(new GeoError(GeoErrorCode.UNSUPPORTED, "Geolocation isn't available here"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(makeCurrentLocation(pos.coords)),
      (err) => reject(mapPositionError(err)),
      { enableHighAccuracy: false, timeout, maximumAge },
    );
  });
}

// Resolve the device position and pin/refresh it at the front of the saved list.
// Returns the location on success; throws GeoError on failure (caller decides UX —
// e.g. fall back to a saved or default location).
export async function resolveCurrentLocation(opts) {
  const loc = await getCurrentLocation(opts);
  upsertLocation(loc, { front: true });
  return loc;
}

// One locations API surface for the rest of the app (implementation lives in state.js).
export { upsertLocation as saveLocation, removeLocation, setActive as switchToLocation, getActiveLocation };

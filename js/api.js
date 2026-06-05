// api.js
// Open-Meteo forecast + geocoding. Responsibilities: build requests, fetch with a
// timeout, normalise the parallel-array response into the app's parsed object
// (times as epoch ms, codes pre-mapped, units already applied via request params),
// derive the rain nowcast, and cache the last good response per location.
// Times are requested as unixtime so they can be formatted in the location's tz.
// (CLAUDE.md §3)

import { ENDPOINTS, FORECAST_FIELDS, LIMITS, NETWORK, RAIN, STORAGE } from "./config.js";
import { getUnits } from "./format.js";
import { describeWeather } from "./wmo.js";

// --- errors -------------------------------------------------------------
export class ApiError extends Error {
  constructor(kind, message, { status } = {}) {
    super(message);
    this.name = "ApiError";
    this.kind = kind; // "network" | "timeout" | "aborted" | "http" | "api" | "parse"
    this.status = status ?? null;
  }
}

// --- low-level fetch: timeout + uniform error mapping -------------------
async function getJSON(url, { signal } = {}) {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, NETWORK.timeoutMs);
  // Chain an external signal (e.g. a superseded search) into our own.
  if (signal) signal.addEventListener("abort", () => ctrl.abort(), { once: true });

  let res;
  try {
    res = await fetch(url, { signal: ctrl.signal });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === "AbortError") {
      throw new ApiError(timedOut ? "timeout" : "aborted", timedOut ? "Request timed out" : "Request cancelled");
    }
    throw new ApiError("network", "Network unavailable");
  }
  clearTimeout(timer);

  let body;
  try {
    body = await res.json();
  } catch {
    throw new ApiError("parse", "Could not read the response");
  }
  if (!res.ok || body?.error) {
    throw new ApiError(res.ok ? "api" : "http", body?.reason || `Request failed (${res.status})`, {
      status: res.status,
    });
  }
  return body;
}

// --- URL builders -------------------------------------------------------
function forecastUrl(lat, lon) {
  const u = getUnits();
  const p = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    timezone: "auto",
    timeformat: "unixtime",
    forecast_days: String(LIMITS.forecastDays),
    current: FORECAST_FIELDS.current.join(","),
    hourly: FORECAST_FIELDS.hourly.join(","),
    daily: FORECAST_FIELDS.daily.join(","),
    minutely_15: FORECAST_FIELDS.minutely_15.join(","),
    temperature_unit: u.temperature,
    wind_speed_unit: u.wind,
    precipitation_unit: u.precipitation,
  });
  return `${ENDPOINTS.forecast}?${p}`;
}

// --- parsing helpers ----------------------------------------------------
const ms = (sec) => (sec == null ? null : sec * 1000);
const startOfHour = (msVal) => msVal - (msVal % 3_600_000);
const roundTo5 = (n) => Math.max(0, Math.round(n / 5) * 5);

function zipHourly(h) {
  const out = [];
  for (let i = 0; i < h.time.length; i++) {
    const isDay = h.is_day[i] === 1;
    out.push({
      time: ms(h.time[i]),
      temp: h.temperature_2m[i],
      feelsLike: h.apparent_temperature[i],
      humidity: h.relative_humidity_2m[i],
      precipProb: h.precipitation_probability[i],
      precip: h.precipitation[i],
      weatherCode: h.weather_code[i],
      condition: describeWeather(h.weather_code[i], isDay),
      windSpeed: h.wind_speed_10m[i],
      windGust: h.wind_gusts_10m[i],
      windDir: h.wind_direction_10m[i],
      uv: h.uv_index[i],
      pressure: h.surface_pressure[i],
      cloudCover: h.cloud_cover[i],
      isDay,
    });
  }
  return out;
}

function zipDaily(d) {
  const out = [];
  for (let i = 0; i < d.time.length; i++) {
    out.push({
      date: ms(d.time[i]),
      weatherCode: d.weather_code[i],
      condition: describeWeather(d.weather_code[i], true),
      tempMax: d.temperature_2m_max[i],
      tempMin: d.temperature_2m_min[i],
      precipProbMax: d.precipitation_probability_max[i],
      precipSum: d.precipitation_sum[i],
      sunrise: ms(d.sunrise[i]),
      sunset: ms(d.sunset[i]),
      uvIndexMax: d.uv_index_max[i],
      windMax: d.wind_speed_10m_max[i],
    });
  }
  return out;
}

// Index of the first row at/after `fromMs` (0 if none is later).
function firstIndexAtOrAfter(rows, fromMs) {
  const i = rows.findIndex((r) => r.time >= fromMs);
  return i < 0 ? 0 : i;
}

// --- rain nowcast (next ~2 h from minutely_15) --------------------------
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Is rain of at least medium intensity expected within the alert window? Drives the
// in-app "rain soon" banner (no push backend — evaluated when the app is open).
function deriveAlert(precipSeries) {
  const buckets = Math.round(RAIN.alertWithinMin / 15); // e.g. 30 min → 2 steps
  for (let i = 0; i <= buckets && i < precipSeries.length; i++) {
    const p = precipSeries[i] ?? 0;
    if (p >= RAIN.medium) {
      const level = p >= RAIN.heavy ? "heavy" : "medium";
      const mins = i * 15;
      return {
        active: true,
        level,
        minutesUntil: mins,
        message: mins <= 0 ? `${cap(level)} rain right now` : `${cap(level)} rain expected in ~${mins} min`,
      };
    }
  }
  return { active: false };
}

function deriveNextRain(minutely, nowMs) {
  // Keep buckets from the in-progress 15-min step forward.
  const future = minutely.filter((m) => m.time + 15 * 60_000 > nowMs);
  const series = future.slice(0, LIMITS.nowcastSteps);
  const precipSeries = series.map((m) => m.precip ?? 0);
  const alert = deriveAlert(precipSeries);
  const rainingNow = series.length > 0 && precipSeries[0] >= RAIN.light;

  let base;
  if (rainingNow) {
    const stopIdx = precipSeries.findIndex((p) => p < RAIN.light);
    if (stopIdx === -1) {
      base = { status: "raining", minutesUntil: null, message: "Raining now" };
    } else {
      const mins = roundTo5(stopIdx * 15);
      base = { status: "stopping", minutesUntil: mins, message: `Rain easing in ~${mins} min` };
    }
  } else {
    const startIdx = precipSeries.findIndex((p) => p >= RAIN.light);
    if (startIdx === -1) {
      const hours = Math.round((series.length * 15) / 60) || 2;
      base = { status: "dry", minutesUntil: null, message: `No rain in the next ${hours} h` };
    } else {
      const mins = roundTo5(startIdx * 15) || 5;
      base = { status: "starting", minutesUntil: mins, message: `Rain starting in ~${mins} min` };
    }
  }
  return { ...base, series: precipSeries, alert };
}

// --- full parse ---------------------------------------------------------
export function parseForecast(raw) {
  const meta = {
    latitude: raw.latitude,
    longitude: raw.longitude,
    timezone: raw.timezone,
    utcOffsetSeconds: raw.utc_offset_seconds,
    elevation: raw.elevation,
    fetchedAt: Date.now(),
  };

  const c = raw.current;
  const nowMs = ms(c.time);
  const daily = zipDaily(raw.daily).slice(0, LIMITS.dailyDays);
  const today = daily[0] ?? {};

  const current = {
    time: nowMs,
    isDay: c.is_day === 1,
    temp: c.temperature_2m,
    feelsLike: c.apparent_temperature,
    humidity: c.relative_humidity_2m,
    precipitation: c.precipitation,
    weatherCode: c.weather_code,
    condition: describeWeather(c.weather_code, c.is_day === 1),
    windSpeed: c.wind_speed_10m,
    windDir: c.wind_direction_10m,
    windGust: c.wind_gusts_10m,
    pressure: c.pressure_msl,
    cloudCover: c.cloud_cover,
    // today's extremes + sun, pulled from daily[0]:
    tempMax: today.tempMax,
    tempMin: today.tempMin,
    sunrise: today.sunrise,
    sunset: today.sunset,
    uvIndexMax: today.uvIndexMax,
  };

  const hourly = zipHourly(raw.hourly); // full 16-day hourly; views slice as needed
  const hourlyNowIndex = firstIndexAtOrAfter(hourly, startOfHour(nowMs));

  const minutelyAll = raw.minutely_15.time.map((t, i) => ({
    time: ms(t),
    precip: raw.minutely_15.precipitation[i],
  }));
  const nextRain = deriveNextRain(minutelyAll, nowMs);
  const minutely15 = minutelyAll.filter((m) => m.time + 15 * 60_000 > nowMs).slice(0, LIMITS.nowcastSteps);

  return { meta, current, hourly, hourlyNowIndex, daily, minutely15, nextRain };
}

// --- public API ---------------------------------------------------------
export async function fetchForecast(location) {
  const raw = await getJSON(forecastUrl(location.latitude, location.longitude));
  const data = parseForecast(raw);
  cacheForecast(location.id, data);
  return data;
}

// Network-first with cache fallback. Returns { data, fromCache, fetchedAt, error? }.
export async function loadForecast(location) {
  try {
    const data = await fetchForecast(location);
    return { data, fromCache: false, fetchedAt: data.meta.fetchedAt };
  } catch (err) {
    const cached = readCache(location.id);
    if (cached) return { data: cached.data, fromCache: true, fetchedAt: cached.fetchedAt, error: err };
    throw err;
  }
}

export async function searchLocations(query, { signal } = {}) {
  const q = (query ?? "").trim();
  if (!q) return [];
  const p = new URLSearchParams({
    name: q,
    count: String(LIMITS.geocodingCount),
    language: "en",
    format: "json",
  });
  const body = await getJSON(`${ENDPOINTS.geocoding}?${p}`, { signal });
  return (body.results ?? []).map(normalizeGeoResult);
}

export function normalizeGeoResult(r) {
  return {
    id: `geo-${r.id}`,
    name: r.name,
    admin1: r.admin1 ?? "",
    country: r.country ?? "",
    countryCode: r.country_code ?? "",
    latitude: r.latitude,
    longitude: r.longitude,
    timezone: r.timezone ?? "auto",
    isCurrent: false,
  };
}

// --- cache (localStorage, per location) ---------------------------------
export function cacheForecast(id, data) {
  try {
    localStorage.setItem(STORAGE.cachePrefix + id, JSON.stringify({ data, fetchedAt: Date.now() }));
  } catch {
    /* storage full/unavailable — non-fatal, we just won't have an offline copy */
  }
}

export function readCache(id) {
  try {
    const raw = localStorage.getItem(STORAGE.cachePrefix + id);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function isFresh(fetchedAt) {
  return Date.now() - fetchedAt < NETWORK.cacheFreshMs;
}

// format.js
// The single home for unit state + all number/date formatting (Intl-based).
// Units are read/written here (getUnits/setUnits) so "which units are active" has
// exactly one owner (CLAUDE.md §8). Every time formatter takes the location's IANA
// timezone, so times render in the *location's* zone, never the device's (§3).

import { DEFAULT_UNITS, UNIT_LABELS } from "./config.js";

let activeUnits = { ...DEFAULT_UNITS };

export function getUnits() {
  return { ...activeUnits };
}

export function setUnits(partial) {
  activeUnits = { ...activeUnits, ...partial };
  return getUnits();
}

export function unitLabel(kind) {
  return UNIT_LABELS[kind]?.[activeUnits[kind]] ?? "";
}

// English, but en-GB gives a 24-hour clock and D/M ordering — better for a European
// user than en-US. One constant so the whole app's locale is easy to change.
const LOCALE = "en-GB";

// --- numbers ------------------------------------------------------------
const EMPTY = "–"; // en-dash placeholder for missing values

export function formatTemp(value, { unit = false } = {}) {
  if (value == null || Number.isNaN(value)) return EMPTY;
  const n = Math.round(value);
  return unit ? `${n}${unitLabel("temperature")}` : `${n}°`;
}

export function formatWind(value) {
  if (value == null) return EMPTY;
  return `${Math.round(value)} ${unitLabel("wind")}`;
}

export function formatPrecip(value, { unit = true } = {}) {
  if (value == null) return EMPTY;
  const n = value.toFixed(1);
  return unit ? `${n} ${unitLabel("precipitation")}` : n;
}

export function formatPercent(value) {
  if (value == null) return EMPTY;
  return `${Math.round(value)}%`;
}

export function formatPressure(value) {
  if (value == null) return EMPTY;
  return `${Math.round(value)} hPa`;
}

// Wind-direction degrees -> 8-point compass.
const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export function windCompass(deg) {
  if (deg == null) return "";
  return COMPASS[Math.round(deg / 45) % 8];
}

// --- dates / times ------------------------------------------------------
// All time inputs are epoch milliseconds; tz is an IANA name (e.g. "Europe/Berlin").
const dtf = (tz, opts) => new Intl.DateTimeFormat(LOCALE, { timeZone: tz, ...opts });

export function formatClock(msVal, tz) {
  // 14:30
  return dtf(tz, { hour: "2-digit", minute: "2-digit", hour12: false }).format(msVal);
}

export function formatHourLabel(msVal, tz) {
  // 14
  return dtf(tz, { hour: "2-digit", hour12: false }).format(msVal);
}

export function formatWeekday(msVal, tz) {
  // Tue
  return dtf(tz, { weekday: "short" }).format(msVal);
}

export function formatDayMonth(msVal, tz) {
  // 3 Jun
  return dtf(tz, { day: "numeric", month: "short" }).format(msVal);
}

// True if two instants fall on the same calendar day in the location's tz —
// used to label "Today" / "Tomorrow" in the daily list.
export function isSameLocalDay(aMs, bMs, tz) {
  const f = dtf(tz, { year: "numeric", month: "2-digit", day: "2-digit" });
  return f.format(aMs) === f.format(bMs);
}

// Saturday/Sunday in the location's tz (en-US gives stable "Sat"/"Sun").
export function isWeekend(ms, tz) {
  const wd = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(ms);
  return wd === "Sat" || wd === "Sun";
}

// Precip-probability → bucket class for colour coding: p0 (none) … p4 (76–100%).
export function precipClass(prob) {
  if (prob == null || prob <= 0) return "p0";
  if (prob <= 25) return "p1";
  if (prob <= 50) return "p2";
  if (prob <= 75) return "p3";
  return "p4";
}

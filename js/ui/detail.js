// ui/detail.js — content for the detail sheet, in two flavours:
//   • metricDetailHTML — tap a metric (wind/humidity/UV/…) → its hourly chart.
//   • dayDetailHTML    — tap a day → that day's summary + hourly strip.
// Both return a `.sheet-inner` string; app.js mounts it in #detail-sheet.

import { iconImg, escapeHtml } from "./helpers.js";
import { lineChartSVG, barChartSVG } from "./chart.js";
import { hourlyView } from "./hourly.js";
import {
  formatTemp, formatWind, formatPercent, formatPressure, formatPrecip,
  formatClock, formatWeekday, formatDayMonth,
} from "../format.js";

const COL_W = 46;
const CHART_H = 96;

// Which detail cells are chart-able, and how to read/colour/format each.
export const METRICS = {
  temp:       { label: "Temperature",   color: "#ff9f43", type: "line", get: (h) => h.temp,       fmt: (v) => formatTemp(v) },
  feelsLike:  { label: "Feels like",    color: "#ffb04a", type: "line", get: (h) => h.feelsLike,  fmt: (v) => formatTemp(v) },
  humidity:   { label: "Humidity",      color: "#5ac8fa", type: "line", get: (h) => h.humidity,   fmt: (v) => formatPercent(v) },
  wind:       { label: "Wind",          color: "#7fd1b9", type: "line", get: (h) => h.windSpeed,  fmt: (v) => formatWind(v) },
  gust:       { label: "Wind gusts",    color: "#9ad0c2", type: "line", get: (h) => h.windGust,   fmt: (v) => formatWind(v) },
  uv:         { label: "UV index",      color: "#ffd166", type: "line", get: (h) => h.uv,         fmt: (v) => (v == null ? "–" : `${Math.round(v)}`) },
  pressure:   { label: "Pressure",      color: "#c4b5fd", type: "line", get: (h) => h.pressure,   fmt: (v) => formatPressure(v) },
  cloudCover: { label: "Cloud cover",   color: "#cbd5e1", type: "line", get: (h) => h.cloudCover, fmt: (v) => formatPercent(v) },
  precipProb: { label: "Chance of rain", color: "#3a8dff", type: "bar", get: (h) => h.precipProb, fmt: (v) => formatPercent(v), max: 100 },
  precip:     { label: "Precipitation", color: "#3a8dff", type: "bar", get: (h) => h.precip,      fmt: (v) => formatPrecip(v) },
};

function chartTrack(hours, tz, m, svg) {
  const cols = hours
    .map(
      (h) =>
        `<div class="dcol" style="width:${COL_W}px"><div class="dcol-time">${formatClock(h.time, tz)}</div>` +
        `<div class="dcol-val">${m.fmt(m.get(h))}</div></div>`,
    )
    .join("");
  return `<div class="dchart-scroll"><div class="dchart-track" style="width:${hours.length * COL_W}px">
    <div class="dchart-band" style="height:${CHART_H}px">${svg}</div>
    <div class="dchart-cols">${cols}</div>
  </div></div>`;
}

export function metricDetailHTML(metricKey, hours, tz) {
  const m = METRICS[metricKey];
  if (!m || hours.length === 0) return "";
  const values = hours.map(m.get);
  const svg =
    m.type === "bar"
      ? barChartSVG(values, { colW: COL_W, height: CHART_H, color: m.color, max: m.max })
      : lineChartSVG(values, { colW: COL_W, height: CHART_H, color: m.color });
  return `<div class="sheet-inner detail-inner">
    <div class="sheet-head"><h2 class="sheet-title">${escapeHtml(m.label)}</h2>
      <button class="link-btn" data-action="close-detail">Done</button></div>
    <div class="detail-now">${m.fmt(m.get(hours[0]))}<span class="detail-now-sub">now</span></div>
    ${chartTrack(hours, tz, m, svg)}
  </div>`;
}

export function dayDetailHTML(day, dayHours, tz) {
  const stat = (label, val) => `<div class="dstat"><span>${label}</span><b>${val}</b></div>`;
  const strip = hourlyView(dayHours, tz, { count: dayHours.length, markNow: false });
  return `<div class="sheet-inner detail-inner">
    <div class="sheet-head"><h2 class="sheet-title">${formatWeekday(day.date, tz)}, ${formatDayMonth(day.date, tz)}</h2>
      <button class="link-btn" data-action="close-detail">Done</button></div>
    <div class="detail-scroll">
      <div class="day-hero">${iconImg(day.condition.icon, "day-hero-icon")}
        <div><div class="day-hero-cond">${escapeHtml(day.condition.label)}</div>
        <div class="day-hero-hilo"><span>H:${formatTemp(day.tempMax)}</span><span>L:${formatTemp(day.tempMin)}</span></div></div>
      </div>
      <div class="dstats">
        ${stat("Chance of rain", formatPercent(day.precipProbMax))}
        ${stat("Precipitation", formatPrecip(day.precipSum))}
        ${stat("Max wind", formatWind(day.windMax))}
        ${stat("UV index", day.uvIndexMax == null ? "–" : Math.round(day.uvIndexMax))}
        ${stat("Sunrise", formatClock(day.sunrise, tz))}
        ${stat("Sunset", formatClock(day.sunset, tz))}
      </div>
      ${strip}
    </div>
  </div>`;
}

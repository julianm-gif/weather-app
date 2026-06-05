// ui/current.js — the hero (name, big temp, condition, hi/lo, feels-like) and the
// "Now" details grid (wind, humidity, UV, pressure, precip, cloud, sunrise/sunset).

import { iconImg, escapeHtml, locationArrow } from "./helpers.js";
import {
  formatTemp, formatWind, windCompass, formatPercent, formatPressure, formatClock, formatPrecip,
} from "../format.js";

export function heroView(location, c, meta, { fromCache, fetchedAt } = {}) {
  const tz = meta.timezone;
  return `<section class="hero">
    <h1 class="hero-name">${location.isCurrent ? locationArrow : ""}${escapeHtml(location.name)}</h1>
    <div class="hero-icon">${iconImg(c.condition.icon)}</div>
    <div class="hero-temp">${formatTemp(c.temp)}</div>
    <div class="hero-cond">${escapeHtml(c.condition.label)}</div>
    <div class="hero-hilo"><span>H:${formatTemp(c.tempMax)}</span><span>L:${formatTemp(c.tempMin)}</span></div>
    <div class="hero-feels">Feels like ${formatTemp(c.feelsLike)}</div>
    ${fromCache ? `<div class="cache-badge">Offline · cached ${formatClock(fetchedAt, tz)}</div>` : ""}
  </section>`;
}

function uvText(uv) {
  if (uv == null) return "–";
  const level = uv < 3 ? "Low" : uv < 6 ? "Moderate" : uv < 8 ? "High" : uv < 11 ? "Very high" : "Extreme";
  return `${Math.round(uv)} <span class="sub-inline">${level}</span>`;
}

export function detailsView(c, meta) {
  const tz = meta.timezone;
  // `metric` (when set) makes the cell tappable → opens that metric's hourly chart.
  const cell = (icon, label, value, sub = "", metric = null) => {
    const attrs = metric
      ? ` class="detail tappable" data-metric="${metric}" role="button" tabindex="0"`
      : ` class="detail"`;
    return `<div${attrs}>
      <div class="detail-head">${iconImg(icon, "detail-icon")}<span>${label}</span>${metric ? '<span class="detail-chevron" aria-hidden="true">›</span>' : ""}</div>
      <div class="detail-val">${value}</div>
      ${sub ? `<div class="detail-sub">${sub}</div>` : ""}
    </div>`;
  };

  return `<section class="card details">
    <h2 class="card-title">Now</h2>
    <div class="detail-grid">
      ${cell("windsock", "Wind", formatWind(c.windSpeed), `${windCompass(c.windDir)} · gusts ${formatWind(c.windGust)}`, "wind")}
      ${cell("humidity", "Humidity", formatPercent(c.humidity), "", "humidity")}
      ${cell("uv-index", "UV index", uvText(c.uvIndexMax), "", "uv")}
      ${cell("barometer", "Pressure", formatPressure(c.pressure), "", "pressure")}
      ${cell("raindrop", "Precipitation", formatPrecip(c.precipitation), "", "precip")}
      ${cell("overcast-day", "Cloud cover", formatPercent(c.cloudCover), "", "cloudCover")}
      ${cell("sunrise", "Sunrise", formatClock(c.sunrise, tz))}
      ${cell("sunset", "Sunset", formatClock(c.sunset, tz))}
    </div>
  </section>`;
}

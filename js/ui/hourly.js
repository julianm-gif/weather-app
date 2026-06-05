// ui/hourly.js — horizontally scrollable hourly strip: time, icon, temperature,
// precip probability. The SVG temperature curve is overlaid across the columns so it
// reads as one continuous line (CLAUDE.md §4, §5).

import { iconImg } from "./helpers.js";
import { formatTemp, formatHourLabel, formatPercent } from "../format.js";
import { tempCurveSVG } from "./tempCurve.js";

const COL_W = 58; // px per hour column
const CURVE_H = 46; // px height of the curve band

export function hourlyView(rows, tz, { count = 24, markNow = true, title = "Hourly" } = {}) {
  const data = rows.slice(0, count);
  if (data.length === 0) return "";
  const svg = tempCurveSVG(data.map((h) => h.temp), { colW: COL_W, height: CURVE_H });

  const cols = data
    .map((h, i) => {
      const label = markNow && i === 0 ? "Now" : formatHourLabel(h.time, tz);
      const precip =
        h.precipProb > 0
          ? `<div class="h-precip">${formatPercent(h.precipProb)}</div>`
          : `<div class="h-precip muted">–</div>`;
      return `<div class="hour" style="width:${COL_W}px">
        <div class="h-time">${label}</div>
        ${iconImg(h.condition.icon, "h-icon")}
        <div class="h-temp">${formatTemp(h.temp)}</div>
        ${precip}
      </div>`;
    })
    .join("");

  return `<section class="card hourly">
    <h2 class="card-title">${title}</h2>
    <div class="hourly-scroll">
      <div class="hourly-track" style="width:${data.length * COL_W}px">
        <div class="hourly-curve" style="height:${CURVE_H}px">${svg}</div>
        <div class="hourly-cols">${cols}</div>
      </div>
    </div>
  </section>`;
}

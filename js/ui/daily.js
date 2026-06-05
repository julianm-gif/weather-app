// ui/daily.js — the up-to-14-day list: weekday, icon, precip probability, and a
// compact temperature-range bar positioned within the week's global min..max so the
// bars are comparable across rows (CLAUDE.md §4).

import { iconImg } from "./helpers.js";
import { formatTemp, formatWeekday, formatPercent, isSameLocalDay, isWeekend, precipClass } from "../format.js";

export function dailyView(daily, tz, nowMs) {
  if (daily.length === 0) return "";
  const gMin = Math.min(...daily.map((d) => d.tempMin));
  const gMax = Math.max(...daily.map((d) => d.tempMax));
  const span = gMax - gMin || 1;

  const rows = daily
    .map((d, i) => {
      const today = isSameLocalDay(d.date, nowMs, tz);
      const name = today ? "Today" : formatWeekday(d.date, tz);
      const weekend = !today && isWeekend(d.date, tz) ? " weekend" : "";
      const left = ((d.tempMin - gMin) / span) * 100;
      const width = Math.max(8, ((d.tempMax - d.tempMin) / span) * 100);
      const precip = `<span class="d-precip ${precipClass(d.precipProbMax)}">${d.precipProbMax > 0 ? formatPercent(d.precipProbMax) : ""}</span>`;
      return `<div class="day tappable" data-day-index="${i}" role="button" tabindex="0" aria-label="${name} forecast">
        <span class="d-name${weekend}">${name}</span>
        ${iconImg(d.condition.icon, "d-icon")}
        ${precip}
        <span class="d-min">${formatTemp(d.tempMin)}</span>
        <span class="d-bar"><span class="d-bar-fill" style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%"></span></span>
        <span class="d-max">${formatTemp(d.tempMax)}</span>
        <span class="d-chevron" aria-hidden="true">›</span>
      </div>`;
    })
    .join("");

  return `<section class="card daily">
    <h2 class="card-title">${daily.length}-day forecast</h2>
    <div class="day-list">${rows}</div>
  </section>`;
}

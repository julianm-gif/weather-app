// ui/render.js — composes one location page from parsed data + fetch status.
// Returns an HTML string; app.js owns when/where it is mounted. Explicit
// loading/error/empty handling lives here so every page state is accounted for.

import { heroView, detailsView } from "./current.js";
import { precipView } from "./precip.js";
import { hourlyView } from "./hourly.js";
import { dailyView } from "./daily.js";
import { skeletonPage, errorBlock } from "./states.js";

function errorMessage(err) {
  switch (err?.kind) {
    case "network":
      return "You appear to be offline, and there's no saved data for this location yet.";
    case "timeout":
      return "The weather service took too long to respond.";
    case "http":
    case "api":
      return "The weather service had a problem. Please try again.";
    default:
      return err?.message || "Couldn't load the forecast.";
  }
}

export function renderPageInner(location, entry) {
  // No data yet → skeleton while loading, error block if the first load failed.
  if (!entry.data) {
    if (entry.status === "error") return `<div class="page-inner">${errorBlock(errorMessage(entry.error))}</div>`;
    return skeletonPage();
  }

  const { data } = entry;
  const { current: c, meta } = data;
  return `<div class="page-inner">
    ${heroView(location, c, meta, { fromCache: entry.fromCache, fetchedAt: entry.fetchedAt })}
    ${precipView(data.nextRain, data.minutely15, meta.timezone)}
    ${hourlyView(data.hourly.slice(data.hourlyNowIndex, data.hourlyNowIndex + 48), meta.timezone)}
    ${dailyView(data.daily, meta.timezone, c.time)}
    ${detailsView(c, meta)}
    <footer class="attribution">Weather data by
      <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo.com</a></footer>
  </div>`;
}

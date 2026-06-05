// ui/precip.js — the "next rain" nowcast: a headline message from the parsed
// nextRain + a 15-min precipitation bar strip over the next ~2 h. The signature
// WetterOnline-flavoured block (CLAUDE.md §4).

import { escapeHtml } from "./helpers.js";

export function precipView(nextRain, minutely, _tz) {
  const series = nextRain.series?.length ? nextRain.series : minutely.map((m) => m.precip ?? 0);
  // Scale bars to the window's own peak, with a floor so a drizzle still reads.
  const peak = Math.max(0.4, ...series);
  const bars = series
    .map((p) => {
      const h = p > 0 ? Math.max(6, Math.round((p / peak) * 100)) : 0;
      return `<div class="pbar"><div class="pbar-fill" style="height:${h}%"></div></div>`;
    })
    .join("");

  const hasAxis = minutely.length > 0;
  const axis = hasAxis
    ? `<div class="pbar-axis"><span>Now</span><span>+1 h</span><span>+2 h</span></div>`
    : "";

  return `<section class="card precip status-${escapeHtml(nextRain.status)}">
    <div class="precip-head">
      <h2 class="card-title">Next rain</h2>
      <button class="precip-radar" data-action="open-radar">Radar ›</button>
    </div>
    <p class="precip-msg">${escapeHtml(nextRain.message)}</p>
    <div class="pbars">${bars}</div>
    ${axis}
  </section>`;
}

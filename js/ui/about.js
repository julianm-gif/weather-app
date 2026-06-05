// ui/about.js — the Settings & About sheet: central unit switches (°C/°F, km·h⁻¹ etc.,
// mm/in), saved-location management, the required Open-Meteo attribution, and the
// "Add to Home Screen" hint (CLAUDE.md §3 attribution, §6 install hint). Service-worker
// status is layered on in Step 5.

import { escapeHtml } from "./helpers.js";
import { UNIT_LABELS } from "../config.js";

const UNIT_OPTIONS = {
  temperature: ["celsius", "fahrenheit"],
  wind: ["kmh", "ms", "mph"],
  precipitation: ["mm", "inch"],
};

const THEME_OPTIONS = [
  ["system", "System"],
  ["light", "Light"],
  ["dark", "Dark"],
];

export function initAbout(sheetEl, { onUnitsChange, onThemeChange, onRemoveLocation, getSnapshot }) {
  const themeGroup = (theme) => {
    const opts = THEME_OPTIONS.map(
      ([v, lbl]) => `<button class="seg${theme === v ? " active" : ""}" data-theme="${v}">${lbl}</button>`,
    ).join("");
    return `<section class="about-sec"><h3 class="about-h">Appearance</h3><div class="seg-group">${opts}</div></section>`;
  };

  const unitGroup = (title, kind, units) => {
    const opts = UNIT_OPTIONS[kind]
      .map(
        (v) =>
          `<button class="seg${units[kind] === v ? " active" : ""}" data-unit-kind="${kind}" data-unit-val="${v}">${escapeHtml(UNIT_LABELS[kind][v])}</button>`,
      )
      .join("");
    return `<section class="about-sec"><h3 class="about-h">${title}</h3><div class="seg-group">${opts}</div></section>`;
  };

  const savedLocations = (locations) => {
    if (!locations.length) return "";
    const items = locations
      .map(
        (l) =>
          `<li class="saved-item"><span>${escapeHtml(l.name)}${l.isCurrent ? " <em>(current)</em>" : ""}</span>` +
          `${l.isCurrent ? "" : `<button class="link-btn danger" data-remove="${l.id}">Remove</button>`}</li>`,
      )
      .join("");
    return `<section class="about-sec"><h3 class="about-h">Saved locations</h3><ul class="saved-list">${items}</ul></section>`;
  };

  function render() {
    const { units, locations, theme } = getSnapshot();
    sheetEl.innerHTML = `
      <div class="sheet-inner">
        <div class="sheet-head">
          <h2 class="sheet-title">Settings</h2>
          <button class="link-btn" data-action="close-about">Done</button>
        </div>
        <div class="about-scroll">
          ${themeGroup(theme)}
          ${unitGroup("Temperature", "temperature", units)}
          ${unitGroup("Wind speed", "wind", units)}
          ${unitGroup("Precipitation", "precipitation", units)}
          ${savedLocations(locations)}
          <section class="about-sec">
            <h3 class="about-h">Install on iPhone</h3>
            <p class="about-p">Tap the Share icon in Safari, then <b>Add to Home Screen</b>. The app then runs
            full-screen with its own icon and shows the last data even offline.</p>
          </section>
          <section class="about-sec">
            <h3 class="about-h">About</h3>
            <p class="about-p">Weather data by
              <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0).<br>
              Animated icons: Meteocons by Bas Milius (MIT).</p>
          </section>
          <section class="about-sec">
            <h3 class="about-h">Disclaimer</h3>
            <p class="about-p">Weather data and alerts are provided for general information only,
              with no guarantee of accuracy, completeness, or availability. This is a personal
              project — don't rely on it for safety-critical decisions, and always check your
              official weather service for warnings. You use it at your own risk.</p>
          </section>
        </div>
      </div>`;
  }

  sheetEl.addEventListener("click", (e) => {
    const themeSeg = e.target.closest("[data-theme]");
    if (themeSeg) {
      onThemeChange(themeSeg.dataset.theme);
      render();
      return;
    }
    const seg = e.target.closest("[data-unit-kind]");
    if (seg) {
      onUnitsChange({ [seg.dataset.unitKind]: seg.dataset.unitVal });
      render();
      return;
    }
    const rm = e.target.closest("[data-remove]");
    if (rm) {
      onRemoveLocation(rm.dataset.remove);
      render();
    }
  });

  return { render };
}

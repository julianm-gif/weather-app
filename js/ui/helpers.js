// ui/helpers.js — tiny shared view utilities (icons, escaping). No state, no DOM refs.

export const ICON_BASE = "assets/weather/";

// Meteocons SVGs animate fine when loaded as <img> (declarative CSS animation, no JS).
export function iconImg(name, cls = "") {
  return `<img class="wx-icon ${cls}" src="${ICON_BASE}${name}.svg" alt="" draggable="false">`;
}

// A small navigation arrow marking the device's "Current location".
export const locationArrow =
  '<svg class="loc-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4.5 20l7.5-3.6 7.5 3.6z"/></svg>';

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

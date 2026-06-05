// ui/search.js — the city-search sheet: a debounced (~300 ms) geocoding input with
// abortable in-flight requests, explicit empty/error states, and a pick callback.
// Builds into a passed-in sheet element and returns a small controller.

import { searchLocations } from "../api.js";
import { escapeHtml } from "./helpers.js";

export function initSearch(sheetEl, { onPick }) {
  sheetEl.innerHTML = `
    <div class="sheet-inner">
      <div class="sheet-head">
        <input id="search-input" class="search-input" type="search" inputmode="search"
               placeholder="Search for a city" autocomplete="off" enterkeyhint="search" aria-label="Search for a city" />
        <button class="link-btn" data-action="close-search">Cancel</button>
      </div>
      <div class="search-results" id="search-results" role="listbox" aria-label="Search results"></div>
    </div>`;

  const input = sheetEl.querySelector("#search-input");
  const results = sheetEl.querySelector("#search-results");
  let timer = null;
  let ctrl = null;

  const message = (text) => {
    results.innerHTML = `<div class="search-empty">${escapeHtml(text)}</div>`;
  };

  const renderList = (items) => {
    if (items.length === 0) {
      message("No matching places.");
      return;
    }
    results.innerHTML = items
      .map((r) => {
        const sub = [r.admin1, r.country].filter(Boolean).join(", ");
        return `<button class="search-item" role="option" data-pick="${encodeURIComponent(JSON.stringify(r))}">
          <span class="si-name">${escapeHtml(r.name)}</span>
          <span class="si-sub">${escapeHtml(sub)}</span>
        </button>`;
      })
      .join("");
  };

  const run = async (q) => {
    if (ctrl) ctrl.abort();
    ctrl = new AbortController();
    results.classList.add("loading");
    try {
      const items = await searchLocations(q, { signal: ctrl.signal });
      renderList(items);
    } catch (err) {
      if (err?.kind !== "aborted") message("Search failed — check your connection.");
    } finally {
      results.classList.remove("loading");
    }
  };

  input.addEventListener("input", () => {
    const q = input.value.trim();
    clearTimeout(timer);
    if (q.length < 2) {
      results.innerHTML = "";
      return;
    }
    timer = setTimeout(() => run(q), 300);
  });

  results.addEventListener("click", (e) => {
    const btn = e.target.closest(".search-item");
    if (!btn) return;
    const place = JSON.parse(decodeURIComponent(btn.dataset.pick));
    onPick(place);
  });

  return {
    focus() {
      setTimeout(() => input.focus(), 60);
    },
    reset() {
      clearTimeout(timer);
      if (ctrl) ctrl.abort();
      input.value = "";
      results.innerHTML = "";
    },
  };
}

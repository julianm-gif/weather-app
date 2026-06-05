// ui/locations.js — the swipeable multi-location pager's small pieces: the page-dot
// strip and a page-element factory. The swipe/scroll-sync logic lives in app.js,
// which owns the DOM lifecycle; this keeps the markup in one tidy place.

export function dotsMarkup(locations, activeId) {
  if (locations.length <= 1) return ""; // no dots needed for a single location
  return locations
    .map(
      (l) =>
        `<button class="dot${l.id === activeId ? " active" : ""}${l.isCurrent ? " is-current" : ""}" ` +
        `role="tab" aria-selected="${l.id === activeId}" data-loc="${l.id}" aria-label="${l.name}"></button>`,
    )
    .join("");
}

export function createPageEl(id) {
  const el = document.createElement("section");
  el.className = "page";
  el.dataset.loc = id;
  return el;
}

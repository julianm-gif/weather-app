// ui/states.js — shared loading / error / empty blocks (CLAUDE.md §8: every load has
// explicit states). Buttons use data-action so the app can delegate clicks centrally.

import { escapeHtml } from "./helpers.js";

export function skeletonPage() {
  return `<div class="page-inner">
    <section class="hero"><div class="skel skel-icon"></div><div class="skel skel-temp"></div><div class="skel skel-line"></div></section>
    <div class="card skel skel-card"></div>
    <div class="card skel skel-card"></div>
    <div class="card skel skel-card tall"></div>
  </div>`;
}

export function errorBlock(message, { showRetry = true } = {}) {
  return `<div class="state-block">
    <div class="state-emoji">⚠️</div>
    <p class="state-msg">${escapeHtml(message)}</p>
    ${showRetry ? `<button class="btn" data-action="retry">Try again</button>` : ""}
  </div>`;
}

export function emptyBlock(message, { actionLabel, action } = {}) {
  return `<div class="state-block">
    <div class="state-emoji">🔍</div>
    <p class="state-msg">${escapeHtml(message)}</p>
    ${actionLabel ? `<button class="btn" data-action="${action}">${escapeHtml(actionLabel)}</button>` : ""}
  </div>`;
}

// theme.js
// The dynamic background: a CSS gradient keyed to the current weather group +
// day/night. One place owns the palette so the whole look stays consistent and
// tunable (CLAUDE.md §5). applyTheme() sets CSS variables on :root, so changing the
// active location transitions the entire app's backdrop in a single write.

import { weatherGroup } from "./wmo.js";

// Three stops per gradient (top → mid → bottom). Dark mode is deliberately deep and
// moody — even the "day" variants stay dark and characterful (richer hues, near-black
// bottoms) so dark mode never looks like a generic bright-blue weather app. The bright
// look lives entirely in light mode (LIGHT_GRADIENTS below).
const GRADIENTS = {
  clear: { day: ["#234e86", "#16315a", "#0a1830"], night: ["#152247", "#0d1730", "#060b18"] },
  partly: { day: ["#2a4c74", "#1b3251", "#0d1c34"], night: ["#172340", "#10192e", "#080d1c"] },
  cloudy: { day: ["#384556", "#272f3d", "#141a23"], night: ["#1f2733", "#161c26", "#0c1118"] },
  fog: { day: ["#3f4855", "#2c333d", "#1a1f27"], night: ["#222731", "#191d25", "#0e1117"] },
  rain: { day: ["#284052", "#1a2c3a", "#0c1824"], night: ["#17242e", "#0f1a22", "#070e15"] },
  snow: { day: ["#34465a", "#243340", "#141d29"], night: ["#1e2733", "#151d27", "#0b1118"] },
  storm: { day: ["#2e2a4c", "#1f1b36", "#100c20"], night: ["#1a1530", "#110d22", "#070512"] },
};

// Light-mode palette: airy pastels keyed to condition (dark text reads on these).
// Not split by day/night — light mode stays light.
const LIGHT_GRADIENTS = {
  clear: ["#7cc0ff", "#a9d6ff", "#e6f3ff"],
  partly: ["#9cc6ef", "#c2dcf2", "#eaf3fb"],
  cloudy: ["#aebccd", "#c6d2df", "#eef1f5"],
  fog: ["#bcc4cd", "#d2d8de", "#eef0f3"],
  rain: ["#92acc6", "#b6cadb", "#e1ebf3"],
  snow: ["#c2d2e6", "#dbe6f1", "#f3f8fc"],
  storm: ["#a39fc4", "#bfbdd6", "#e7e7f1"],
};

let themeSetting = "dark"; // "system" | "light" | "dark"
let lastCode = null;
let lastIsDay = true;

export function effectiveMode() {
  if (themeSetting === "system") {
    return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return themeSetting;
}

function stops(code, isDay) {
  if (effectiveMode() === "light") {
    return LIGHT_GRADIENTS[weatherGroup(code)] ?? LIGHT_GRADIENTS.clear;
  }
  const set = GRADIENTS[weatherGroup(code)] ?? GRADIENTS.clear;
  return isDay ? set.day : set.night;
}

export function gradientFor(code, isDay) {
  const [a, b, c] = stops(code, isDay);
  return {
    css: `linear-gradient(160deg, ${a} 0%, ${b} 55%, ${c} 100%)`,
    themeColor: b, // used for the iOS status-bar / meta theme-color
    isDay: !!isDay,
  };
}

// Set the theme preference and re-apply the current gradient under the new mode.
export function setThemeMode(setting) {
  themeSetting = setting || "dark";
  if (lastCode != null) applyTheme(lastCode, lastIsDay);
  else document.documentElement.dataset.mode = effectiveMode();
  return effectiveMode();
}

// Re-apply when the OS theme changes, but only while following "system".
window.matchMedia?.("(prefers-color-scheme: light)").addEventListener?.("change", () => {
  if (themeSetting === "system" && lastCode != null) applyTheme(lastCode, lastIsDay);
});

let activeLayer = null; // which of the two backdrop layers currently shows

export function applyTheme(code, isDay, { root = document.documentElement } = {}) {
  lastCode = code;
  lastIsDay = isDay;
  const g = gradientFor(code, isDay);
  root.style.setProperty("--theme-color", g.themeColor);
  root.dataset.daytime = g.isDay ? "day" : "night";
  root.dataset.mode = effectiveMode();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", g.themeColor);

  // Cross-fade: paint the new gradient onto the hidden layer, then swap visibility.
  const a = document.getElementById("bg-a");
  const b = document.getElementById("bg-b");
  if (a && b) {
    const next = activeLayer === a ? b : a;
    next.style.backgroundImage = g.css;
    next.classList.add("show");
    if (activeLayer && activeLayer !== next) activeLayer.classList.remove("show");
    activeLayer = next;
  } else {
    root.style.setProperty("--bg", g.css); // fallback if layers are absent
  }
  return g;
}

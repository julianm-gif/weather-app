// theme.js
// The dynamic background: a CSS gradient keyed to the current weather group +
// day/night. One place owns the palette so the whole look stays consistent and
// tunable (CLAUDE.md §5). applyTheme() sets CSS variables on :root, so changing the
// active location transitions the entire app's backdrop in a single write.

import { weatherGroup } from "./wmo.js";

// Three stops per gradient (top → mid → bottom). Dark, modern, "alive".
const GRADIENTS = {
  clear: { day: ["#3a8dff", "#1e5fd0", "#123e94"], night: ["#1b2a5e", "#111a3c", "#0a1026"] },
  partly: { day: ["#4f9bf0", "#3f72c4", "#2b4d8f"], night: ["#232f55", "#1a2342", "#11182e"] },
  cloudy: { day: ["#7089a6", "#566c87", "#3e4f64"], night: ["#2b3346", "#222838", "#171b27"] },
  fog: { day: ["#8a96a3", "#6f7b89", "#59636f"], night: ["#2f3540", "#262b34", "#1b1f26"] },
  rain: { day: ["#4b6884", "#35506d", "#213a52"], night: ["#1f2c3c", "#18222f", "#101620"] },
  snow: { day: ["#8aa1bd", "#6f88a6", "#566e8a"], night: ["#2a3447", "#212a39", "#161c27"] },
  storm: { day: ["#4a4a73", "#38345a", "#241f3e"], night: ["#20203a", "#18162b", "#0f0e1c"] },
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

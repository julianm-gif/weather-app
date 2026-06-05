// config.js
// Central settings + constants. Unit *defaults* live here; the live (user-toggled)
// units are owned by format.js (getUnits/setUnits) so there is one source of truth.
// Everything else — endpoints, request fields, storage keys, limits — lives here so
// no other module hard-codes a URL or a magic number. (CLAUDE.md §3, §8)

export const DEFAULT_UNITS = {
  temperature: "celsius", // "celsius" | "fahrenheit"
  wind: "kmh", // "kmh" | "ms" | "mph" | "kn"
  precipitation: "mm", // "mm" | "inch"
};

// Display labels keyed by the API unit value.
export const UNIT_LABELS = {
  temperature: { celsius: "°C", fahrenheit: "°F" },
  wind: { kmh: "km/h", ms: "m/s", mph: "mph", kn: "kn" },
  precipitation: { mm: "mm", inch: "in" },
};

export const ENDPOINTS = {
  forecast: "https://api.open-meteo.com/v1/forecast",
  geocoding: "https://geocoding-api.open-meteo.com/v1/search",
  // airQuality reserved for Phase 2 (pollen):
  // "https://air-quality-api.open-meteo.com/v1/air-quality"
};

// Requested variables, kept as arrays so they read cleanly and edit in one place.
export const FORECAST_FIELDS = {
  current: [
    "temperature_2m", "relative_humidity_2m", "apparent_temperature", "is_day",
    "precipitation", "weather_code", "wind_speed_10m", "wind_direction_10m",
    "wind_gusts_10m", "pressure_msl", "cloud_cover",
  ],
  hourly: [
    "temperature_2m", "apparent_temperature", "relative_humidity_2m",
    "precipitation_probability", "precipitation", "weather_code",
    "wind_speed_10m", "wind_gusts_10m", "wind_direction_10m",
    "uv_index", "surface_pressure", "cloud_cover", "is_day",
  ],
  daily: [
    "weather_code", "temperature_2m_max", "temperature_2m_min",
    "precipitation_probability_max", "precipitation_sum", "sunrise", "sunset",
    "uv_index_max", "wind_speed_10m_max",
  ],
  minutely_15: ["precipitation"],
};

export const LIMITS = {
  forecastDays: 16, // fetch the max Open-Meteo allows…
  dailyDays: 14, // …surface 14 in the UI (mirrors WetterOnline's trend)
  hourlyHours: 48, // hours shown in the scrollable strip / curve
  detailHours: 24, // hours shown in a tapped metric's detail chart
  nowcastSteps: 8, // 8 × 15 min = next 2 h for the rain nowcast
  geocodingCount: 10,
};

// Rain intensity thresholds in mm per 15-min step, plus the in-app alert window.
// medium ≈ 2 mm/h, heavy ≈ 6 mm/h. Used by the nowcast + the "rain soon" banner.
export const RAIN = {
  light: 0.1,
  medium: 0.5,
  heavy: 1.5,
  alertWithinMin: 30, // banner if rain ≥ medium is expected within this window
};

export const NETWORK = {
  timeoutMs: 12000, // abort a stalled fetch
  cacheFreshMs: 10 * 60 * 1000, // a cached response younger than this is "fresh"
};

// localStorage keys (all namespaced under wx.*).
export const STORAGE = {
  units: "wx.units",
  locations: "wx.locations",
  activeId: "wx.activeId",
  theme: "wx.theme",
  disclaimerAck: "wx.disclaimerAck",
  cachePrefix: "wx.cache.", // + location id
};

// Theme mode: "system" follows the OS, otherwise forced light/dark. Default dark.
export const DEFAULT_THEME = "dark"; // "system" | "light" | "dark"

// Used before any saved location exists and as a geolocation-denied fallback.
export const DEFAULT_LOCATION = {
  id: "default-berlin",
  name: "Berlin",
  admin1: "Berlin",
  country: "Germany",
  latitude: 52.52,
  longitude: 13.405,
  timezone: "Europe/Berlin",
  isCurrent: false,
};

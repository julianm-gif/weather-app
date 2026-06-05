// wmo.js
// WMO weather interpretation codes (0–99, WMO table 4677 as served by Open-Meteo)
// -> human label + Meteocons icon name. Icons resolve to a day/night variant where
// one exists; otherwise a single name serves both. Files are vendored under
// assets/weather/<name>.svg. Unknown codes fall back gracefully. (CLAUDE.md §3, §5)

const dn = (day, night) => ({ day, night });

export const WMO = {
  0: { label: "Clear sky", icon: dn("clear-day", "clear-night") },
  1: { label: "Mainly clear", icon: dn("clear-day", "clear-night") },
  2: { label: "Partly cloudy", icon: dn("partly-cloudy-day", "partly-cloudy-night") },
  3: { label: "Overcast", icon: dn("overcast-day", "overcast-night") },

  45: { label: "Fog", icon: dn("fog-day", "fog-night") },
  48: { label: "Rime fog", icon: dn("fog-day", "fog-night") },

  51: { label: "Light drizzle", icon: dn("partly-cloudy-day-drizzle", "partly-cloudy-night-drizzle") },
  53: { label: "Drizzle", icon: "drizzle" },
  55: { label: "Heavy drizzle", icon: "drizzle" },
  56: { label: "Freezing drizzle", icon: "sleet" },
  57: { label: "Freezing drizzle", icon: "sleet" },

  61: { label: "Light rain", icon: dn("partly-cloudy-day-rain", "partly-cloudy-night-rain") },
  63: { label: "Rain", icon: "rain" },
  65: { label: "Heavy rain", icon: "rain" },
  66: { label: "Freezing rain", icon: "sleet" },
  67: { label: "Freezing rain", icon: "sleet" },

  71: { label: "Light snow", icon: dn("partly-cloudy-day-snow", "partly-cloudy-night-snow") },
  73: { label: "Snow", icon: "snow" },
  75: { label: "Heavy snow", icon: "snow" },
  77: { label: "Snow grains", icon: "snow" },

  80: { label: "Light showers", icon: dn("partly-cloudy-day-rain", "partly-cloudy-night-rain") },
  81: { label: "Showers", icon: "rain" },
  82: { label: "Violent showers", icon: "rain" },

  85: { label: "Snow showers", icon: dn("partly-cloudy-day-snow", "partly-cloudy-night-snow") },
  86: { label: "Heavy snow showers", icon: "snow" },

  95: { label: "Thunderstorm", icon: dn("thunderstorms-day", "thunderstorms-night") },
  96: { label: "Thunderstorm, hail", icon: dn("thunderstorms-day-rain", "thunderstorms-night-rain") },
  99: { label: "Thunderstorm, hail", icon: dn("thunderstorms-day-rain", "thunderstorms-night-rain") },
};

const FALLBACK = { label: "—", icon: dn("clear-day", "clear-night") };

// Resolve a code (+ day/night) to { code, label, icon }. `icon` is a bare Meteocons
// name; the UI builds the path assets/weather/<icon>.svg.
export function describeWeather(code, isDay = true) {
  const entry = WMO[code] ?? FALLBACK;
  const icon =
    typeof entry.icon === "string"
      ? entry.icon
      : isDay
        ? entry.icon.day
        : entry.icon.night;
  return { code, label: entry.label, icon };
}

// Coarse condition bucket for the dynamic background gradient (theme.js, step 4).
export function weatherGroup(code) {
  if (code === 0 || code === 1) return "clear";
  if (code === 2) return "partly";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return "snow";
  if (code >= 95) return "storm";
  return "clear";
}

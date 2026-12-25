import type { WeatherGlyphKind, WeatherIconKind } from "./weather-code";

export type ForecastIconMotionVariant = "sky" | "precipitation" | "atmospheric";

export const FORECAST_ICON_STAGGER_STEP_MS = 28;
export const FORECAST_ICON_MAX_DELAY_MS = 360;

/**
 * Computes a capped stagger delay (ms) for forecast table weather icons so
 * rows cascade crisply into view without making lower rows feel sluggish.
 */
export function forecastIconDelayMs(
  rowIndex: number,
  options?: { stepMs?: number; maxDelayMs?: number },
): number {
  const stepMs = options?.stepMs ?? FORECAST_ICON_STAGGER_STEP_MS;
  const maxDelayMs = options?.maxDelayMs ?? FORECAST_ICON_MAX_DELAY_MS;
  if (!Number.isFinite(rowIndex) || rowIndex <= 0 || stepMs <= 0 || maxDelayMs <= 0) {
    return 0;
  }
  return Math.min(Math.floor(rowIndex) * stepMs, maxDelayMs);
}

/**
 * Maps a weather icon kind to a subtle, meteorologically authentic CSS
 * entrance trajectory ("sky" radial bloom, "precipitation" downward arrival,
 * or "atmospheric" soft upward drift).
 */
export function forecastIconMotionVariant(kind: WeatherIconKind): ForecastIconMotionVariant {
  switch (kind) {
    case "clear":
    case "partly-cloudy":
      return "sky";
    case "drizzle":
    case "rain":
    case "showers":
    case "snow":
    case "thunder":
      return "precipitation";
    case "cloudy":
    case "fog":
    default:
      return "atmospheric";
  }
}

/**
 * Stable React key for an icon entrance wrapper so changing location/slot
 * weather conditions cleanly replays the entrance animation.
 */
export function forecastIconEntranceKey(slotId: string, glyph: WeatherGlyphKind): string {
  return `${slotId}:${glyph}`;
}

import { describe, expect, it } from "vitest";

import {
  FORECAST_ICON_MAX_DELAY_MS,
  FORECAST_ICON_STAGGER_STEP_MS,
  forecastIconDelayMs,
  forecastIconEntranceKey,
  forecastIconMotionVariant,
} from "./forecast-motion";
import type { WeatherIconKind } from "./weather-code";

describe("forecastIconDelayMs", () => {
  it("staggers rows linearly and caps at maxDelayMs", () => {
    expect(forecastIconDelayMs(0)).toBe(0);
    expect(forecastIconDelayMs(1)).toBe(FORECAST_ICON_STAGGER_STEP_MS);
    expect(forecastIconDelayMs(4)).toBe(FORECAST_ICON_STAGGER_STEP_MS * 4);
    expect(forecastIconDelayMs(50)).toBe(FORECAST_ICON_MAX_DELAY_MS);
  });

  it("clamps negative, non-finite, and fractional inputs safely", () => {
    expect(forecastIconDelayMs(-3)).toBe(0);
    expect(forecastIconDelayMs(Number.NaN)).toBe(0);
    expect(forecastIconDelayMs(Number.POSITIVE_INFINITY)).toBe(0);
    expect(forecastIconDelayMs(2.9)).toBe(FORECAST_ICON_STAGGER_STEP_MS * 2);
  });

  it("honors custom step and cap options", () => {
    expect(forecastIconDelayMs(3, { stepMs: 40, maxDelayMs: 100 })).toBe(100);
    expect(forecastIconDelayMs(2, { stepMs: 40, maxDelayMs: 100 })).toBe(80);
  });
});

describe("forecastIconMotionVariant", () => {
  const expectations: Record<WeatherIconKind, "sky" | "precipitation" | "atmospheric"> = {
    clear: "sky",
    "partly-cloudy": "sky",
    cloudy: "atmospheric",
    fog: "atmospheric",
    drizzle: "precipitation",
    rain: "precipitation",
    showers: "precipitation",
    snow: "precipitation",
    thunder: "precipitation",
  };

  it("classifies every WeatherIconKind into an entrance motion family", () => {
    for (const [kind, expected] of Object.entries(expectations)) {
      expect(forecastIconMotionVariant(kind as WeatherIconKind)).toBe(expected);
    }
  });
});

describe("forecastIconEntranceKey", () => {
  it("combines slot id and glyph cleanly", () => {
    expect(forecastIconEntranceKey("2026-12-23T18:00", "rain")).toBe("2026-12-23T18:00:rain");
    expect(forecastIconEntranceKey("2026-12-24", "sun")).toBe("2026-12-24:sun");
  });
});

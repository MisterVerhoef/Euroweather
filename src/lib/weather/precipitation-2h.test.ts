import { describe, expect, it } from "vitest";

import {
  buildShortTermPrecipSeries,
  buildSmoothAreaPath,
  buildSmoothLinePath,
  nicePrecipYMax,
  precipRateIntensityLabelNl,
} from "./precipitation-2h";
import type { WeatherConditions } from "./types";

function makeHourly(times: string[], precips: number[]): WeatherConditions[] {
  return times.map((time, i) => ({
    time,
    temperature2m: 9,
    precipitation: precips[i] ?? 0,
    windSpeed10m: 12,
    windDirection10m: 220,
    cloudCover: 80,
    weatherCode: 3,
  }));
}

describe("buildShortTermPrecipSeries", () => {
  it("reports a calm dry 2-hour series when minutely_15 precipitation is zero", () => {
    const series = buildShortTermPrecipSeries({
      precipitation2h: [
        { time: "2026-12-23T16:15", precipitationMm: 0 },
        { time: "2026-12-23T16:30", precipitationMm: 0 },
        { time: "2026-12-23T16:45", precipitationMm: 0 },
        { time: "2026-12-23T17:00", precipitationMm: 0 },
        { time: "2026-12-23T17:15", precipitationMm: 0 },
      ],
      hourly: [],
    });

    expect(series).not.toBeNull();
    expect(series?.isDry).toBe(true);
    expect(series?.isQuarterHour).toBe(true);
    expect(series?.resolutionLabel).toBe("Per 15 min");
    expect(series?.totalMm).toBe(0);
    expect(series?.peakRateMmH).toBe(0);
    expect(series?.yMaxMmH).toBe(2);
    expect(series?.summaryNl).toBe("Droog de komende 2 uur");
  });

  it("converts 15-minute mm amounts to mm/u intensity and scales Y axis nicely", () => {
    const series = buildShortTermPrecipSeries({
      precipitation2h: [
        { time: "2026-12-23T16:15", precipitationMm: 0 },
        { time: "2026-12-23T16:30", precipitationMm: 0.4 },
        { time: "2026-12-23T16:45", precipitationMm: 1.2 }, // 4.8 mm/u
        { time: "2026-12-23T17:00", precipitationMm: 0.5 },
        { time: "2026-12-23T17:15", precipitationMm: 0 },
      ],
      hourly: [],
    });

    expect(series).not.toBeNull();
    expect(series?.isDry).toBe(false);
    expect(series?.peakIndex).toBe(2);
    expect(series?.peakRateMmH).toBe(4.8);
    expect(series?.totalMm).toBe(2.1);
    expect(series?.yMaxMmH).toBe(10);
    expect(series?.summaryNl).toBe("Matige regen verwacht · 2,1 mm");
    expect(series?.points[2]?.clock).toBe("16:45");
  });

  it("falls back to next hourly slots when minutely_15 is absent", () => {
    const series = buildShortTermPrecipSeries({
      hourly: makeHourly(
        ["2026-12-23T16:00", "2026-12-23T17:00", "2026-12-23T18:00"],
        [0.2, 0.6, 0.1],
      ),
    });

    expect(series).not.toBeNull();
    expect(series?.isQuarterHour).toBe(false);
    expect(series?.resolutionLabel).toBe("Per uur");
    expect(series?.totalMm).toBe(0.8);
    expect(series?.peakRateMmH).toBe(0.6);
  });

  it("returns null when neither minutely_15 nor enough hourly slots exist", () => {
    expect(buildShortTermPrecipSeries({ hourly: [] })).toBeNull();
  });
});

describe("precipitation chart helpers", () => {
  it("picks nice rounded Y-axis ceilings", () => {
    expect(nicePrecipYMax(0)).toBe(2);
    expect(nicePrecipYMax(1.4)).toBe(2);
    expect(nicePrecipYMax(3.2)).toBe(5);
    expect(nicePrecipYMax(7)).toBe(10);
    expect(nicePrecipYMax(14)).toBe(20);
    expect(nicePrecipYMax(24)).toBe(30);
  });

  it("labels intensities clearly in Dutch", () => {
    expect(precipRateIntensityLabelNl(0)).toBe("Droog");
    expect(precipRateIntensityLabelNl(0.2)).toBe("Motregen / zeer licht");
    expect(precipRateIntensityLabelNl(1.2)).toBe("Lichte regen");
    expect(precipRateIntensityLabelNl(4.0)).toBe("Matige regen");
    expect(precipRateIntensityLabelNl(9.5)).toBe("Zware regen");
  });

  it("clamps smooth cubic control points strictly within [topY, baselineY]", () => {
    const pts = [
      { x: 0, y: 100 },
      { x: 40, y: 100 },
      { x: 80, y: 20 },
      { x: 120, y: 100 },
    ];
    const line = buildSmoothLinePath(pts, 10, 100);
    const yValues = [...line.matchAll(/,(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    expect(yValues.length).toBeGreaterThan(0);
    for (const y of yValues) {
      expect(y).toBeGreaterThanOrEqual(10);
      expect(y).toBeLessThanOrEqual(100);
    }
    const area = buildSmoothAreaPath(pts, 10, 100);
    expect(area.endsWith("Z")).toBe(true);
  });
});

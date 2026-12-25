import { describe, expect, it } from "vitest";

import type { DailyForecast, WeatherConditions } from "./types";
import {
  computeForecastSectorStats,
  dayMatchesWindSector,
  hourMatchesWindSector,
  matchesWindSector,
} from "./wind-sector-filter";

const HOURLY_SAMPLE: WeatherConditions[] = [
  {
    time: "2026-12-23T12:00",
    temperature2m: 8,
    precipitation: 0,
    weatherCode: 3,
    cloudCover: 80,
    windSpeed10m: 24,
    windDirection10m: 225, // ZW, Bft 4
    isDay: true,
  },
  {
    time: "2026-12-23T13:00",
    temperature2m: 10,
    precipitation: 0.6,
    weatherCode: 61,
    cloudCover: 95,
    windSpeed10m: 44,
    windDirection10m: 230, // ZW, Bft 6
    isDay: true,
  },
  {
    time: "2026-12-23T14:00",
    temperature2m: 7,
    precipitation: 0,
    weatherCode: 1,
    cloudCover: 30,
    windSpeed10m: 14,
    windDirection10m: 315, // NW, Bft 3
    isDay: true,
  },
  {
    time: "2026-12-23T15:00",
    temperature2m: 6,
    precipitation: 0,
    weatherCode: 0,
    cloudCover: 10,
    windSpeed10m: 0.2, // Windstil (calm) — should NOT match ZW even at 225 deg
    windDirection10m: 225,
    isDay: true,
  },
];

const DAILY_SAMPLE: DailyForecast[] = [
  {
    date: "2026-12-24",
    temperatureMin: 4,
    temperatureMax: 9,
    precipitationSum: 0,
    windSpeedMax: 30,
    windDirectionDominant: 220, // ZW
    weatherCode: 3,
  },
  {
    date: "2026-12-25",
    temperatureMin: 2,
    temperatureMax: 7,
    precipitationSum: 2.1,
    windSpeedMax: 22,
    windDirectionDominant: 90, // O
    weatherCode: 61,
  },
];

describe("wind-sector-filter", () => {
  it("matches directional wind accurately and excludes calm (windstil) readings", () => {
    expect(matchesWindSector(24, 225, "ZW")).toBe(true);
    expect(matchesWindSector(24, 225, "W")).toBe(false);
    expect(matchesWindSector(0.2, 225, "ZW")).toBe(false);
    expect(hourMatchesWindSector(HOURLY_SAMPLE[0]!, "ZW")).toBe(true);
    expect(hourMatchesWindSector(HOURLY_SAMPLE[3]!, "ZW")).toBe(false);
    expect(dayMatchesWindSector(DAILY_SAMPLE[0]!, "ZW")).toBe(true);
    expect(dayMatchesWindSector(DAILY_SAMPLE[1]!, "ZW")).toBe(false);
  });

  it("computes calibrated sector statistics across hourly and daily forecast slices", () => {
    const stats = computeForecastSectorStats(HOURLY_SAMPLE, DAILY_SAMPLE, "ZW");

    expect(stats.code).toBe("ZW");
    expect(stats.nameNl).toBe("Zuidwest");
    expect(stats.matchingHoursCount).toBe(2);
    expect(stats.totalHoursCount).toBe(4);
    expect(stats.hourlySharePct).toBe(50);
    expect(stats.matchingDaysCount).toBe(1);
    expect(stats.totalDaysCount).toBe(2);
    expect(stats.totalMatchesCount).toBe(3);
    expect(stats.avgSpeedKmh).toBe(34);
    expect(stats.minSpeedKmh).toBe(24);
    expect(stats.maxSpeedKmh).toBe(44);
    expect(stats.avgBeaufort).toBe(5);
    expect(stats.maxBeaufort).toBe(6);
    expect(stats.dominantBand).toBe("krachtig");
    expect(stats.peakLabel).toBe("13:00");
    expect(stats.avgTempC).toBe(9);
    expect(stats.precipHoursCount).toBe(1);
  });

  it("falls back to matching daily rows when no hourly slots match the sector", () => {
    const stats = computeForecastSectorStats(HOURLY_SAMPLE, DAILY_SAMPLE, "O");

    expect(stats.matchingHoursCount).toBe(0);
    expect(stats.matchingDaysCount).toBe(1);
    expect(stats.totalMatchesCount).toBe(1);
    expect(stats.avgSpeedKmh).toBe(22);
    expect(stats.maxSpeedKmh).toBe(22);
    expect(stats.avgBeaufort).toBe(4);
    expect(stats.maxBeaufort).toBe(4);
    expect(stats.dominantBand).toBe("matig");
    expect(stats.peakLabel).toBeTruthy();
    expect(stats.avgTempC).toBeNull();
  });

  it("returns zeroed stats cleanly when a sector has no matches at all", () => {
    const stats = computeForecastSectorStats(HOURLY_SAMPLE, DAILY_SAMPLE, "N");

    expect(stats.totalMatchesCount).toBe(0);
    expect(stats.matchingHoursCount).toBe(0);
    expect(stats.matchingDaysCount).toBe(0);
    expect(stats.avgSpeedKmh).toBe(0);
    expect(stats.maxBeaufort).toBe(0);
    expect(stats.dominantBand).toBeNull();
    expect(stats.peakLabel).toBeNull();
    expect(stats.avgTempC).toBeNull();
  });
});

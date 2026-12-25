import {
  beaufortDescriptionNl,
  formatForecastDayNl,
  isWindstil,
  windSpeedToBeaufort,
} from "./format";
import { formatHourlyClock } from "./hourly";
import type { DailyForecast, WeatherConditions } from "./types";
import {
  WIND_SECTORS,
  bearingToSectorCode,
  beaufortToWindBand,
  type WindForceBandKey,
  type WindSectorCode,
} from "./wind-rose";

export type ForecastWindFilterMode = "filter" | "highlight";

export type ForecastSectorStats = {
  code: WindSectorCode;
  nameNl: string;
  centerDeg: number;
  matchingHoursCount: number;
  totalHoursCount: number;
  hourlySharePct: number;
  matchingDaysCount: number;
  totalDaysCount: number;
  totalMatchesCount: number;
  avgSpeedKmh: number;
  minSpeedKmh: number;
  maxSpeedKmh: number;
  avgBeaufort: number;
  maxBeaufort: number;
  maxBeaufortLabel: string;
  dominantBand: WindForceBandKey | null;
  peakLabel: string | null;
  avgTempC: number | null;
  precipHoursCount: number;
};

/**
 * Checks whether a meteorological wind reading belongs to a specific 8-point compass sector.
 * Calm winds (Bft 0 / windstil) never match a directional sector.
 */
export function matchesWindSector(
  speedKmh: number,
  directionDeg: number,
  sector: WindSectorCode,
): boolean {
  if (!Number.isFinite(speedKmh) || !Number.isFinite(directionDeg)) {
    return false;
  }
  if (isWindstil(speedKmh)) {
    return false;
  }
  return bearingToSectorCode(directionDeg) === sector;
}

export function hourMatchesWindSector(
  hour: WeatherConditions,
  sector: WindSectorCode,
): boolean {
  return matchesWindSector(hour.windSpeed10m, hour.windDirection10m, sector);
}

export function dayMatchesWindSector(
  day: DailyForecast,
  sector: WindSectorCode,
): boolean {
  return matchesWindSector(day.windSpeedMax, day.windDirectionDominant, sector);
}

/**
 * Computes detailed wind direction statistics for a selected compass sector
 * across the forecast's hourly slice and subsequent daily rows.
 */
export function computeForecastSectorStats(
  hourly: WeatherConditions[],
  daily: DailyForecast[],
  sector: WindSectorCode,
): ForecastSectorStats {
  const meta =
    WIND_SECTORS.find((item) => item.code === sector) ?? WIND_SECTORS[0];

  const matchingHours = hourly.filter((hour) =>
    hourMatchesWindSector(hour, sector),
  );
  const matchingDays = daily.filter((day) => dayMatchesWindSector(day, sector));

  const matchingHoursCount = matchingHours.length;
  const totalHoursCount = hourly.length;
  const matchingDaysCount = matchingDays.length;
  const totalDaysCount = daily.length;
  const totalMatchesCount = matchingHoursCount + matchingDaysCount;

  const hourlySharePct =
    totalHoursCount > 0 ? (matchingHoursCount / totalHoursCount) * 100 : 0;

  // Prefer hourly samples for speed & peak stats when present; otherwise fall back to matching daily rows.
  let speedSum = 0;
  let minSpeedKmh = Number.POSITIVE_INFINITY;
  let maxSpeedKmh = 0;
  let peakLabel: string | null = null;

  if (matchingHoursCount > 0) {
    for (const hour of matchingHours) {
      const speed = Math.max(0, hour.windSpeed10m);
      speedSum += speed;
      if (speed < minSpeedKmh) minSpeedKmh = speed;
      if (speed > maxSpeedKmh) {
        maxSpeedKmh = speed;
        peakLabel = formatHourlyClock(hour.time);
      }
    }
  } else if (matchingDaysCount > 0) {
    for (const day of matchingDays) {
      const speed = Math.max(0, day.windSpeedMax);
      speedSum += speed;
      if (speed < minSpeedKmh) minSpeedKmh = speed;
      if (speed > maxSpeedKmh) {
        maxSpeedKmh = speed;
        peakLabel = formatForecastDayNl(day.date);
      }
    }
  }

  const speedSampleCount =
    matchingHoursCount > 0 ? matchingHoursCount : matchingDaysCount;
  const avgSpeedKmh = speedSampleCount > 0 ? speedSum / speedSampleCount : 0;
  const resolvedMinSpeed =
    speedSampleCount > 0 && Number.isFinite(minSpeedKmh) ? minSpeedKmh : 0;
  const avgBeaufort =
    speedSampleCount > 0 ? windSpeedToBeaufort(avgSpeedKmh) : 0;
  const maxBeaufort =
    speedSampleCount > 0 ? windSpeedToBeaufort(maxSpeedKmh) : 0;

  let avgTempC: number | null = null;
  let precipHoursCount = 0;
  if (matchingHoursCount > 0) {
    let tempSum = 0;
    for (const hour of matchingHours) {
      tempSum += hour.temperature2m;
      if (hour.precipitation > 0) {
        precipHoursCount += 1;
      }
    }
    avgTempC = tempSum / matchingHoursCount;
  }

  return {
    code: meta.code,
    nameNl: meta.nameNl,
    centerDeg: meta.centerDeg,
    matchingHoursCount,
    totalHoursCount,
    hourlySharePct,
    matchingDaysCount,
    totalDaysCount,
    totalMatchesCount,
    avgSpeedKmh,
    minSpeedKmh: resolvedMinSpeed,
    maxSpeedKmh,
    avgBeaufort,
    maxBeaufort,
    maxBeaufortLabel: beaufortDescriptionNl(maxBeaufort),
    dominantBand: beaufortToWindBand(maxBeaufort),
    peakLabel,
    avgTempC,
    precipHoursCount,
  };
}

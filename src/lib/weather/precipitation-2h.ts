import { formatOneDecimalNl, formatUpdatedClock } from "./format";
import { takeNextHours } from "./hourly";
import type { WeatherForecastResponse } from "./types";

export type ShortTermPrecipPoint = {
  /** Local Europe/Amsterdam ISO timestamp (YYYY-MM-DDTHH:MM). */
  time: string;
  /** Clock string for labels (HH:MM). */
  clock: string;
  /** Interval precipitation in mm. */
  precipitationMm: number;
  /** Equivalent precipitation intensity in mm/u. */
  rateMmH: number;
};

export type ShortTermPrecipSeries = {
  points: ShortTermPrecipPoint[];
  /** Total expected precipitation across the 2-hour window (mm). */
  totalMm: number;
  /** Peak intensity inside the window (mm/u). */
  peakRateMmH: number;
  /** Index of the highest intensity slot. */
  peakIndex: number;
  /** Clean upper bound for the Y-axis (mm/u). */
  yMaxMmH: number;
  /** True when negligible or zero precipitation is expected. */
  isDry: boolean;
  /** Human-readable Dutch summary sentence. */
  summaryNl: string;
  /** Source interval label ("Per 15 min" or "Per uur"). */
  resolutionLabel: "Per 15 min" | "Per uur";
  /** True when backed by Open-Meteo 15-minute data instead of hourly fallback. */
  isQuarterHour: boolean;
};

/** Smallest calm ceiling (mm/u) so dry/drizzle charts stay readable without noise. */
const BASE_Y_MAX_MM_H = 2;
/** Below this total (mm) we describe the 2-hour window as dry. */
const DRY_TOTAL_THRESHOLD_MM = 0.05;
/** Below this rate (mm/u) a slot is treated as dry. */
const DRY_RATE_THRESHOLD_MM_H = 0.05;

export function nicePrecipYMax(peakRateMmH: number): number {
  if (!Number.isFinite(peakRateMmH) || peakRateMmH <= 1.6) {
    return BASE_Y_MAX_MM_H;
  }
  if (peakRateMmH <= 4) {
    return 5;
  }
  if (peakRateMmH <= 8.5) {
    return 10;
  }
  if (peakRateMmH <= 17) {
    return 20;
  }
  return Math.ceil(peakRateMmH / 10) * 10;
}

export function precipRateIntensityLabelNl(rateMmH: number): string {
  if (!Number.isFinite(rateMmH) || rateMmH < DRY_RATE_THRESHOLD_MM_H) {
    return "Droog";
  }
  if (rateMmH < 0.5) {
    return "Motregen / zeer licht";
  }
  if (rateMmH < 2) {
    return "Lichte regen";
  }
  if (rateMmH < 7.5) {
    return "Matige regen";
  }
  return "Zware regen";
}

function summarize2h(totalMm: number, peakRateMmH: number, isDry: boolean): string {
  if (isDry) {
    return "Droog de komende 2 uur";
  }
  const label =
    peakRateMmH < 0.5
      ? "Lichte motregen"
      : precipRateIntensityLabelNl(peakRateMmH);
  return `${label} verwacht · ${formatOneDecimalNl(totalMm)} mm`;
}

/**
 * Build the 2-hour precipitation intensity series for the weather details panel.
 * Prefers Open-Meteo `minutely_15` precipitation slots (converting mm/15min to mm/u via ×4).
 * Falls back gracefully to the next 3 hourly slots if an older cached response lacks `precipitation2h`.
 */
export function buildShortTermPrecipSeries(
  forecast: Pick<WeatherForecastResponse, "precipitation2h" | "hourly">,
): ShortTermPrecipSeries | null {
  const quarterSlots = forecast.precipitation2h ?? [];

  if (quarterSlots.length >= 2) {
    const windowSlots = quarterSlots.slice(0, 9);
    const points: ShortTermPrecipPoint[] = windowSlots.map((slot) => {
      const mm = Math.max(0, slot.precipitationMm);
      return {
        time: slot.time,
        clock: formatUpdatedClock(slot.time),
        precipitationMm: mm,
        rateMmH: Math.round(mm * 4 * 100) / 100,
      };
    });
    // Open-Meteo returns 9 boundary points (8 intervals of 15 min) for 2 hours.
    const intervalSum = windowSlots
      .slice(0, Math.min(8, windowSlots.length))
      .reduce((acc, slot) => acc + Math.max(0, slot.precipitationMm), 0);
    return finalizeSeries(points, intervalSum, true);
  }

  const nextHours = takeNextHours(forecast.hourly, 3);
  if (nextHours.length < 2) {
    return null;
  }
  const points: ShortTermPrecipPoint[] = nextHours.map((slot) => {
    const mm = Math.max(0, slot.precipitation);
    return {
      time: slot.time,
      clock: formatUpdatedClock(slot.time),
      precipitationMm: mm,
      rateMmH: Math.round(mm * 100) / 100,
    };
  });
  const totalMm = nextHours
    .slice(0, 2)
    .reduce((acc, slot) => acc + Math.max(0, slot.precipitation), 0);
  return finalizeSeries(points, totalMm, false);
}

function finalizeSeries(
  points: ShortTermPrecipPoint[],
  totalMm: number,
  isQuarterHour: boolean,
): ShortTermPrecipSeries {
  let peakIndex = 0;
  let peakRateMmH = 0;
  for (let i = 0; i < points.length; i++) {
    const rate = points[i]!.rateMmH;
    if (rate > peakRateMmH) {
      peakRateMmH = rate;
      peakIndex = i;
    }
  }
  const isDry =
    totalMm < DRY_TOTAL_THRESHOLD_MM && peakRateMmH < DRY_RATE_THRESHOLD_MM_H;
  return {
    points,
    totalMm: Math.round(totalMm * 100) / 100,
    peakRateMmH,
    peakIndex,
    yMaxMmH: nicePrecipYMax(peakRateMmH),
    isDry,
    summaryNl: summarize2h(totalMm, peakRateMmH, isDry),
    resolutionLabel: isQuarterHour ? "Per 15 min" : "Per uur",
    isQuarterHour,
  };
}

/**
 * Color accent along our radar palette for a precipitation rate (mm/u).
 */
export function precipBarColorForRate(rateMmH: number): string {
  if (rateMmH < DRY_RATE_THRESHOLD_MM_H) return "var(--border)";
  if (rateMmH < 1) return "#5aa9e6";
  if (rateMmH < 2.5) return "#2f7fe0";
  if (rateMmH < 5) return "#2fa866";
  if (rateMmH < 10) return "#e6b822";
  if (rateMmH < 20) return "#e88b2d";
  return "#e04b3a";
}

export type ChartPoint = { x: number; y: number };

/**
 * Smooth SVG cubic curve using Catmull-Rom-like horizontal tangents clamped to
 * stay strictly between `topY` and `baselineY` (never dips below 0 mm/u).
 */
export function buildSmoothLinePath(
  points: readonly ChartPoint[],
  topY: number,
  baselineY: number,
): string {
  if (points.length === 0) return "";
  if (points.length === 1) {
    return `M${points[0]!.x.toFixed(1)},${points[0]!.y.toFixed(1)}`;
  }
  const clampY = (y: number) => Math.max(topY, Math.min(baselineY, y));
  let d = `M${points[0]!.x.toFixed(1)},${clampY(points[0]!.y).toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(points.length - 1, i + 2)]!;
    const dx = p2.x - p1.x;
    const m1 = p1.y === baselineY && p2.y === baselineY ? 0 : (p2.y - p0.y) / 6;
    const m2 = p1.y === baselineY && p2.y === baselineY ? 0 : (p3.y - p1.y) / 6;
    const cp1x = p1.x + dx / 3;
    const cp1y = clampY(p1.y + m1);
    const cp2x = p2.x - dx / 3;
    const cp2y = clampY(p2.y - m2);
    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${clampY(p2.y).toFixed(1)}`;
  }
  return d;
}

export function buildSmoothAreaPath(
  points: readonly ChartPoint[],
  topY: number,
  baselineY: number,
): string {
  if (points.length < 2) return "";
  const line = buildSmoothLinePath(points, topY, baselineY);
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return `${line} L${last.x.toFixed(1)},${baselineY.toFixed(1)} L${first.x.toFixed(1)},${baselineY.toFixed(1)} Z`;
}

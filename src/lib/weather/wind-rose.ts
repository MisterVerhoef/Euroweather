import {
  beaufortDescriptionNl,
  formatForecastDayNl,
  windSpeedToBeaufort,
} from "./format";
import { formatHourlyClock, takeNextHours } from "./hourly";
import type { DailyForecast, WeatherConditions } from "./types";

export const WIND_SECTORS = [
  { code: "N", nameNl: "Noord", centerDeg: 0 },
  { code: "NO", nameNl: "Noordoost", centerDeg: 45 },
  { code: "O", nameNl: "Oost", centerDeg: 90 },
  { code: "ZO", nameNl: "Zuidoost", centerDeg: 135 },
  { code: "Z", nameNl: "Zuid", centerDeg: 180 },
  { code: "ZW", nameNl: "Zuidwest", centerDeg: 225 },
  { code: "W", nameNl: "West", centerDeg: 270 },
  { code: "NW", nameNl: "Noordwest", centerDeg: 315 },
] as const;

export type WindSectorCode = (typeof WIND_SECTORS)[number]["code"];

export type WindForceBandKey = "zwak" | "matig" | "krachtig" | "hard";

export type WindForceBandMeta = {
  key: WindForceBandKey;
  label: string;
  shortLabel: string;
  bftRange: string;
  color: string;
};

/**
 * Calibrated meteorological Beaufort intensity bands (cool -> warm progression).
 * Always paired with explicit text labels (never hue-only).
 */
export const WIND_FORCE_BANDS: readonly WindForceBandMeta[] = [
  {
    key: "zwak",
    label: "Zwak",
    shortLabel: "Bft 1–2",
    bftRange: "1–2",
    color: "var(--wind-band-light)",
  },
  {
    key: "matig",
    label: "Matig",
    shortLabel: "Bft 3–4",
    bftRange: "3–4",
    color: "var(--wind-band-moderate)",
  },
  {
    key: "krachtig",
    label: "Krachtig",
    shortLabel: "Bft 5–6",
    bftRange: "5–6",
    color: "var(--wind-band-strong)",
  },
  {
    key: "hard",
    label: "Hard / storm",
    shortLabel: "Bft 7+",
    bftRange: "7+",
    color: "var(--wind-band-gale)",
  },
] as const;

export type WindRoseWindow = "24h" | "48h" | "daily";

export type WindSample = {
  speedKmh: number;
  directionDeg: number;
  label: string;
};

export type WindRoseBandSlice = {
  key: WindForceBandKey;
  count: number;
  startPct: number;
  endPct: number;
};

export type WindRoseSector = {
  code: WindSectorCode;
  nameNl: string;
  centerDeg: number;
  count: number;
  sharePct: number;
  avgKmh: number;
  maxKmh: number;
  avgBeaufort: number;
  maxBeaufort: number;
  maxBeaufortLabel: string;
  bands: WindRoseBandSlice[];
  sampleLabels: string[];
};

export type WindRoseSummary = {
  sectors: WindRoseSector[];
  totalCount: number;
  directedCount: number;
  calmCount: number;
  calmPct: number;
  dominantSector: WindRoseSector | null;
  maxSectorSharePct: number;
  ringMaxPct: number;
  ringStepsPct: number[];
  peakKmh: number;
  peakBeaufort: number;
  peakDirection: WindSectorCode | null;
  avgKmh: number;
  avgBeaufort: number;
};

/** Maps a meteorological bearing (0..360) to one of the 8 Dutch compass codes. */
export function bearingToSectorIndex(degrees: number): number {
  const normalized = ((degrees % 360) + 360) % 360;
  return Math.round(normalized / 45) % 8;
}

export function bearingToSectorCode(degrees: number): WindSectorCode {
  return WIND_SECTORS[bearingToSectorIndex(degrees)].code;
}

/** Classifies a Beaufort force (1..12) into one of the 4 stacked rose bands. */
export function beaufortToWindBand(bft: number): WindForceBandKey | null {
  if (bft <= 0) return null;
  if (bft <= 2) return "zwak";
  if (bft <= 4) return "matig";
  if (bft <= 6) return "krachtig";
  return "hard";
}

/** Computes clean concentric ring ceiling (%) so petals use 65%–95% of radius. */
export function computeWindRoseRingMaxPct(maxSectorSharePct: number): number {
  if (!Number.isFinite(maxSectorSharePct) || maxSectorSharePct <= 0) {
    return 40;
  }
  const candidates = [20, 30, 40, 50, 60, 80, 100];
  for (const cap of candidates) {
    if (maxSectorSharePct <= cap) {
      return cap;
    }
  }
  return 100;
}

/** Extracts labeled wind samples for the chosen time window. */
export function extractWindSamples(
  hourly: WeatherConditions[],
  daily: DailyForecast[],
  windowKind: WindRoseWindow,
): WindSample[] {
  if (windowKind === "daily") {
    return daily
      .filter(
        (day) =>
          Number.isFinite(day.windSpeedMax) &&
          Number.isFinite(day.windDirectionDominant),
      )
      .map((day) => ({
        speedKmh: Math.max(0, day.windSpeedMax),
        directionDeg: day.windDirectionDominant,
        label: formatForecastDayNl(day.date),
      }));
  }

  const limit = windowKind === "24h" ? 24 : 48;
  const slice = takeNextHours(hourly, limit);
  return slice
    .filter(
      (hour) =>
        Number.isFinite(hour.windSpeed10m) &&
        Number.isFinite(hour.windDirection10m),
    )
    .map((hour) => ({
      speedKmh: Math.max(0, hour.windSpeed10m),
      directionDeg: hour.windDirection10m,
      label: formatHourlyClock(hour.time),
    }));
}

/** Aggregates wind samples into an 8-sector Beaufort-stacked wind rose model. */
export function buildWindRose(samples: WindSample[]): WindRoseSummary {
  const buckets = WIND_SECTORS.map((meta) => ({
    meta,
    count: 0,
    speedSum: 0,
    maxKmh: 0,
    bandCounts: {
      zwak: 0,
      matig: 0,
      krachtig: 0,
      hard: 0,
    } as Record<WindForceBandKey, number>,
    sampleLabels: [] as string[],
  }));

  let calmCount = 0;
  let totalSpeedSum = 0;
  let peakKmh = 0;
  let peakDirection: WindSectorCode | null = null;

  for (const sample of samples) {
    const speed = Math.max(0, sample.speedKmh);
    const bft = windSpeedToBeaufort(speed);
    totalSpeedSum += speed;

    if (speed > peakKmh) {
      peakKmh = speed;
      peakDirection = bft > 0 ? bearingToSectorCode(sample.directionDeg) : null;
    }

    const band = beaufortToWindBand(bft);
    if (!band) {
      calmCount += 1;
      continue;
    }

    const idx = bearingToSectorIndex(sample.directionDeg);
    const bucket = buckets[idx];
    bucket.count += 1;
    bucket.speedSum += speed;
    if (speed > bucket.maxKmh) {
      bucket.maxKmh = speed;
    }
    bucket.bandCounts[band] += 1;
    if (bucket.sampleLabels.length < 6) {
      bucket.sampleLabels.push(sample.label);
    }
  }

  const totalCount = samples.length;
  const directedCount = totalCount - calmCount;

  const sectors: WindRoseSector[] = buckets.map((bucket) => {
    const sharePct = totalCount > 0 ? (bucket.count / totalCount) * 100 : 0;
    const avgKmh = bucket.count > 0 ? bucket.speedSum / bucket.count : 0;
    const avgBeaufort = bucket.count > 0 ? windSpeedToBeaufort(avgKmh) : 0;
    const maxBeaufort = bucket.count > 0 ? windSpeedToBeaufort(bucket.maxKmh) : 0;

    let runningPct = 0;
    const bands: WindRoseBandSlice[] = WIND_FORCE_BANDS.map((bandMeta) => {
      const bandCount = bucket.bandCounts[bandMeta.key];
      const deltaPct = totalCount > 0 ? (bandCount / totalCount) * 100 : 0;
      const startPct = runningPct;
      const endPct = runningPct + deltaPct;
      runningPct = endPct;
      return {
        key: bandMeta.key,
        count: bandCount,
        startPct,
        endPct,
      };
    });

    return {
      code: bucket.meta.code,
      nameNl: bucket.meta.nameNl,
      centerDeg: bucket.meta.centerDeg,
      count: bucket.count,
      sharePct,
      avgKmh,
      maxKmh: bucket.maxKmh,
      avgBeaufort,
      maxBeaufort,
      maxBeaufortLabel: beaufortDescriptionNl(maxBeaufort),
      bands,
      sampleLabels: bucket.sampleLabels,
    };
  });

  let dominantSector: WindRoseSector | null = null;
  let maxSectorSharePct = 0;
  for (const sector of sectors) {
    if (sector.sharePct > maxSectorSharePct) {
      maxSectorSharePct = sector.sharePct;
    }
    if (
      sector.count > 0 &&
      (!dominantSector ||
        sector.count > dominantSector.count ||
        (sector.count === dominantSector.count && sector.maxKmh > dominantSector.maxKmh))
    ) {
      dominantSector = sector;
    }
  }

  const ringMaxPct = computeWindRoseRingMaxPct(maxSectorSharePct);
  const ringStepsPct = [Math.round(ringMaxPct / 2), ringMaxPct];
  const avgKmh = totalCount > 0 ? totalSpeedSum / totalCount : 0;

  return {
    sectors,
    totalCount,
    directedCount,
    calmCount,
    calmPct: totalCount > 0 ? (calmCount / totalCount) * 100 : 0,
    dominantSector,
    maxSectorSharePct,
    ringMaxPct,
    ringStepsPct,
    peakKmh,
    peakBeaufort: windSpeedToBeaufort(peakKmh),
    peakDirection,
    avgKmh,
    avgBeaufort: windSpeedToBeaufort(avgKmh),
  };
}

/** Converts compass degrees (0° = North/top, clockwise) to SVG Cartesian point. */
export function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  compassDeg: number,
): { x: number; y: number } {
  const rad = ((compassDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

/**
 * Generates an SVG annular sector path between `innerRadius` and `outerRadius`
 * centered at `(cx, cy)` spanning `centerDeg ± halfSweepDeg`.
 */
export function describeWindSectorPath(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  centerDeg: number,
  halfSweepDeg = 18,
): string {
  if (outerRadius <= innerRadius || outerRadius <= 0) {
    return "";
  }
  const startDeg = centerDeg - halfSweepDeg;
  const endDeg = centerDeg + halfSweepDeg;

  const outerStart = polarToCartesian(cx, cy, outerRadius, startDeg);
  const outerEnd = polarToCartesian(cx, cy, outerRadius, endDeg);
  const largeArc = halfSweepDeg * 2 > 180 ? 1 : 0;

  if (innerRadius <= 0.01) {
    return [
      `M ${cx.toFixed(2)} ${cy.toFixed(2)}`,
      `L ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
      `A ${outerRadius.toFixed(2)} ${outerRadius.toFixed(2)} 0 ${largeArc} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
      "Z",
    ].join(" ");
  }

  const innerEnd = polarToCartesian(cx, cy, innerRadius, endDeg);
  const innerStart = polarToCartesian(cx, cy, innerRadius, startDeg);

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${outerRadius.toFixed(2)} ${outerRadius.toFixed(2)} 0 ${largeArc} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${innerRadius.toFixed(2)} ${innerRadius.toFixed(2)} 0 ${largeArc} 0 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

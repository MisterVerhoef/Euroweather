import {
  formatIntegerNl,
  formatOneDecimalNl,
  windDirectionToCompass,
  windSpeedToBeaufort,
} from "./format";
import { floorToLocalHour, formatHourlyClock } from "./hourly";
import type { WeatherConditions, WeatherForecastResponse } from "./types";
import { classifyUvIndex } from "./uv";

export type AdviceHorizon = "3h" | "today";

export type AdviceTone = "positive" | "neutral" | "caution" | "warning";

export type OutdoorSignalKey = "cycling" | "outdoor" | "gear";

export type OutdoorSignal = {
  key: OutdoorSignalKey;
  categoryNl: string;
  statusNl: string;
  detailNl: string;
  tone: AdviceTone;
};

export type DryWindow = {
  startClock: string;
  endClock: string;
  hoursCount: number;
};

export type OutdoorAdviceSummary = {
  horizon: AdviceHorizon;
  headlineNl: string;
  sublineNl: string;
  tempMinC: number;
  tempMaxC: number;
  dryWindow: DryWindow | null;
  signals: OutdoorSignal[];
};

const RAIN_THRESHOLD_MM = 0.1;
const HEAVY_RAIN_MM = 1.5;

function hourKeyOf(iso: string): string {
  return iso.slice(0, 13);
}

function dayKeyOf(iso: string): string {
  return iso.slice(0, 10);
}

function nextClockLabel(iso: string): string {
  const hour = Number(iso.slice(11, 13));
  if (!Number.isFinite(hour)) {
    return formatHourlyClock(iso);
  }
  const next = (hour + 1) % 24;
  return `${String(next).padStart(2, "0")}:00`;
}

/**
 * Select hourly slots relevant to the requested horizon, starting at the
 * current whole hour so advice looks forward from now.
 */
export function selectAdviceHours(
  hourly: WeatherConditions[],
  currentTime: string,
  horizon: AdviceHorizon,
): WeatherConditions[] {
  if (hourly.length === 0) {
    return [];
  }
  const currentFloor = floorToLocalHour(currentTime) ?? currentTime;
  const fromNow = hourly.filter((h) => h.time >= currentFloor);
  const source = fromNow.length > 0 ? fromNow : hourly;

  if (horizon === "3h") {
    return source.slice(0, 4);
  }

  const todayKey = dayKeyOf(currentFloor);
  const remainingToday = source.filter((h) => dayKeyOf(h.time) === todayKey);
  // Late in the evening (< 3 hours left today), look ahead 8 hours so advice stays useful.
  if (remainingToday.length >= 3) {
    return remainingToday;
  }
  return source.slice(0, Math.min(8, source.length));
}

/** Find the longest contiguous dry period (>= 1 hour) within the slice. */
export function findBestDryWindow(hours: WeatherConditions[]): DryWindow | null {
  if (hours.length === 0) {
    return null;
  }

  let bestStart = -1;
  let bestLen = 0;
  let runStart = -1;
  let runLen = 0;

  for (let i = 0; i < hours.length; i++) {
    const isDry = hours[i]!.precipitation < RAIN_THRESHOLD_MM;
    if (isDry) {
      if (runStart === -1) {
        runStart = i;
      }
      runLen += 1;
      if (runLen > bestLen) {
        bestStart = runStart;
        bestLen = runLen;
      }
    } else {
      runStart = -1;
      runLen = 0;
    }
  }

  if (bestStart === -1 || bestLen === 0) {
    return null;
  }

  const first = hours[bestStart]!;
  const last = hours[bestStart + bestLen - 1]!;
  return {
    startClock: formatHourlyClock(first.time),
    endClock: nextClockLabel(last.time),
    hoursCount: bestLen,
  };
}

function buildHeadline(
  hours: WeatherConditions[],
  horizon: AdviceHorizon,
  maxBft: number,
  maxWindCompass: string,
): string {
  const wetIndices: number[] = [];
  let maxRain = 0;
  for (let i = 0; i < hours.length; i++) {
    const p = hours[i]!.precipitation;
    if (p >= RAIN_THRESHOLD_MM) {
      wetIndices.push(i);
      if (p > maxRain) maxRain = p;
    }
  }

  const horizonPhrase = horizon === "3h" ? "de komende 3 uur" : "de rest van de dag";
  const rainWord = maxRain >= HEAVY_RAIN_MM ? "stevige regen" : "lichte regen";

  if (wetIndices.length === 0) {
    const avgClouds =
      hours.reduce((acc, h) => acc + h.cloudCover, 0) / Math.max(1, hours.length);
    if (maxBft >= 6) {
      return `Droog ${horizonPhrase}, maar stevige wind (Bft ${maxBft} ${maxWindCompass})`;
    }
    if (avgClouds <= 35) {
      return `Droog en zonnig ${horizonPhrase}`;
    }
    if (avgClouds <= 70) {
      return `Droog met af en toe zon ${horizonPhrase}`;
    }
    return `Droog maar bewolkt ${horizonPhrase}`;
  }

  const firstWetIdx = wetIndices[0]!;
  const lastWetIdx = wetIndices[wetIndices.length - 1]!;

  // Currently dry, rain arriving later
  if (firstWetIdx > 0) {
    const rainStartsAt = formatHourlyClock(hours[firstWetIdx]!.time);
    return `Droog tot ${rainStartsAt}, daarna kans op ${rainWord}`;
  }

  // Wet throughout the whole slice
  if (wetIndices.length === hours.length) {
    return `Aanhoudend ${rainWord} ${horizonPhrase}`;
  }

  // Rain now, clearing up later in the slice
  const clearsAt = nextClockLabel(hours[lastWetIdx]!.time);
  if (lastWetIdx < hours.length - 1) {
    return `Regen tot ca. ${clearsAt}, daarna droger`;
  }

  return `Wisselvallig met ${rainWord} ${horizonPhrase}`;
}

function buildSubline(
  hours: WeatherConditions[],
  tempMinC: number,
  tempMaxC: number,
  dryWindow: DryWindow | null,
  maxBft: number,
  maxWindCompass: string,
): string {
  const minLabel = formatIntegerNl(tempMinC);
  const maxLabel = formatIntegerNl(tempMaxC);
  const tempPart =
    minLabel === maxLabel ? `Rond ${maxLabel}°` : `${minLabel}° tot ${maxLabel}°`;

  const allDry = dryWindow !== null && dryWindow.hoursCount === hours.length;
  const parts: string[] = [tempPart];

  if (!allDry && dryWindow && dryWindow.hoursCount >= 2) {
    parts.push(`Beste droge venster ${dryWindow.startClock}–${dryWindow.endClock}`);
  } else if (maxBft >= 5) {
    parts.push(`Wind tot Bft ${maxBft} ${maxWindCompass}`);
  } else {
    const avgBft = Math.round(
      hours.reduce((acc, h) => acc + windSpeedToBeaufort(h.windSpeed10m), 0) /
        Math.max(1, hours.length),
    );
    parts.push(avgBft <= 2 ? "Rustige wind" : `Matige wind (Bft ${avgBft})`);
  }

  return parts.join(" · ");
}

function buildCyclingSignal(
  wetCount: number,
  totalRainMm: number,
  maxBft: number,
  maxWindCompass: string,
  minTempC: number,
): OutdoorSignal {
  if (minTempC <= 0.5 && wetCount > 0) {
    return {
      key: "cycling",
      categoryNl: "Fietsen",
      statusNl: "Opletten",
      detailNl: "Kans op gladheid",
      tone: "warning",
    };
  }
  if (maxBft >= 6 || totalRainMm >= 3) {
    return {
      key: "cycling",
      categoryNl: "Fietsen",
      statusNl: "Lastig",
      detailNl:
        maxBft >= 6
          ? `Hardere wind Bft ${maxBft} ${maxWindCompass}`
          : `Nat (${formatOneDecimalNl(totalRainMm)} mm)`,
      tone: "warning",
    };
  }
  if (wetCount > 0 || maxBft >= 5) {
    return {
      key: "cycling",
      categoryNl: "Fietsen",
      statusNl: "Matig",
      detailNl:
        wetCount > 0
          ? `Buien · Bft ${maxBft}`
          : `Stevige wind Bft ${maxBft} ${maxWindCompass}`,
      tone: "caution",
    };
  }
  return {
    key: "cycling",
    categoryNl: "Fietsen",
    statusNl: "Goed",
    detailNl: maxBft <= 2 ? "Droog · weinig wind" : `Droog · Bft ${maxBft} ${maxWindCompass}`,
    tone: "positive",
  };
}

function formatCompactWindow(window: DryWindow): string {
  const startH = Number(window.startClock.slice(0, 2));
  const endH = Number(window.endClock.slice(0, 2));
  if (Number.isFinite(startH) && Number.isFinite(endH)) {
    return `${startH}–${endH}u`;
  }
  return `${window.startClock}–${window.endClock}`;
}

function buildOutdoorSignal(
  wetCount: number,
  hoursCount: number,
  maxBft: number,
  avgTempC: number,
  dryWindow: DryWindow | null,
): OutdoorSignal {
  const wetRatio = wetCount / Math.max(1, hoursCount);
  if (maxBft >= 7 || wetRatio >= 0.6) {
    return {
      key: "outdoor",
      categoryNl: "Buiten",
      statusNl: maxBft >= 7 ? "Onstuimig" : "Nat",
      detailNl:
        dryWindow && dryWindow.hoursCount >= 1
          ? `Kort droog ${formatCompactWindow(dryWindow)}`
          : "Binnen prettiger",
      tone: "warning",
    };
  }
  if (wetCount > 0) {
    return {
      key: "outdoor",
      categoryNl: "Buiten",
      statusNl: "Wisselend",
      detailNl:
        dryWindow && dryWindow.hoursCount >= 1
          ? `Droog ${formatCompactWindow(dryWindow)}`
          : "Lichte buien mogelijk",
      tone: "caution",
    };
  }
  if (avgTempC < 7) {
    return {
      key: "outdoor",
      categoryNl: "Buiten",
      statusNl: "Fris",
      detailNl: `Droog, rond ${formatIntegerNl(avgTempC)}°`,
      tone: "neutral",
    };
  }
  return {
    key: "outdoor",
    categoryNl: "Buiten",
    statusNl: "Prettig",
    detailNl: `Droog, rond ${formatIntegerNl(avgTempC)}°`,
    tone: "positive",
  };
}

function buildGearSignal(
  forecast: Pick<WeatherForecastResponse, "uvIndex">,
  wetCount: number,
  firstWetClock: string | null,
  minTempC: number,
  maxTempC: number,
  maxBft: number,
): OutdoorSignal {
  if (wetCount > 0) {
    return {
      key: "gear",
      categoryNl: "Meenemen",
      statusNl: "Regenjas",
      detailNl: firstWetClock ? `Regen vanaf ${firstWetClock}` : "Paraplu handig",
      tone: "caution",
    };
  }

  const uvPeak = forecast.uvIndex?.maxToday ?? 0;
  if (uvPeak >= 3) {
    const uvBand = classifyUvIndex(uvPeak);
    return {
      key: "gear",
      categoryNl: "Zon & UV",
      statusNl: uvPeak >= 6 ? "SPF 30+" : "Zonnebrand",
      detailNl: `UV ${formatOneDecimalNl(uvPeak)} (${uvBand.label.toLowerCase()})`,
      tone: uvPeak >= 6 ? "warning" : "caution",
    };
  }

  if (minTempC <= 5) {
    return {
      key: "gear",
      categoryNl: "Kleding",
      statusNl: "Warme jas",
      detailNl: maxBft >= 4 ? "Voelt frisser door wind" : "Koud buiten",
      tone: "neutral",
    };
  }

  if (maxTempC >= 20) {
    return {
      key: "gear",
      categoryNl: "Kleding",
      statusNl: "Luchtig",
      detailNl: "Geen jas nodig",
      tone: "positive",
    };
  }

  return {
    key: "gear",
    categoryNl: "Kleding",
    statusNl: "Tussenjas",
    detailNl: "Geen regenkleding nodig",
    tone: "positive",
  };
}

/**
 * Compute a concise, deterministic Dutch hourly weather summary and 3 outdoor
 * decision cues from the forecast payload.
 */
export function buildOutdoorAdvice(
  forecast: Pick<WeatherForecastResponse, "current" | "hourly" | "uvIndex">,
  horizon: AdviceHorizon = "3h",
): OutdoorAdviceSummary | null {
  const hours = selectAdviceHours(forecast.hourly, forecast.current.time, horizon);
  if (hours.length === 0) {
    return null;
  }

  let tempMinC = hours[0]!.temperature2m;
  let tempMaxC = hours[0]!.temperature2m;
  let tempSum = 0;
  let totalRainMm = 0;
  let wetCount = 0;
  let firstWetClock: string | null = null;
  let maxWindSpeed = -1;
  let maxWindDir = hours[0]!.windDirection10m;

  for (const h of hours) {
    if (h.temperature2m < tempMinC) tempMinC = h.temperature2m;
    if (h.temperature2m > tempMaxC) tempMaxC = h.temperature2m;
    tempSum += h.temperature2m;

    if (h.precipitation >= RAIN_THRESHOLD_MM) {
      wetCount += 1;
      totalRainMm += h.precipitation;
      if (firstWetClock === null) {
        firstWetClock = formatHourlyClock(h.time);
      }
    }

    if (h.windSpeed10m > maxWindSpeed) {
      maxWindSpeed = h.windSpeed10m;
      maxWindDir = h.windDirection10m;
    }
  }

  const avgTempC = tempSum / hours.length;
  const maxBft = windSpeedToBeaufort(Math.max(0, maxWindSpeed));
  const maxWindCompass = windDirectionToCompass(maxWindDir);
  const dryWindow = findBestDryWindow(hours);

  const headlineNl = buildHeadline(hours, horizon, maxBft, maxWindCompass);
  const sublineNl = buildSubline(
    hours,
    tempMinC,
    tempMaxC,
    dryWindow,
    maxBft,
    maxWindCompass,
  );

  // If the current hour itself is wet, avoid claiming rain starts "vanaf" current clock
  const currentKey = hourKeyOf(floorToLocalHour(forecast.current.time) ?? forecast.current.time);
  const firstHourKey = hourKeyOf(hours[0]!.time);
  const futureRainClock =
    firstWetClock &&
    !(hours[0]!.precipitation >= RAIN_THRESHOLD_MM && firstHourKey === currentKey)
      ? firstWetClock
      : null;

  const signals: OutdoorSignal[] = [
    buildCyclingSignal(wetCount, totalRainMm, maxBft, maxWindCompass, tempMinC),
    buildOutdoorSignal(wetCount, hours.length, maxBft, avgTempC, dryWindow),
    buildGearSignal(forecast, wetCount, futureRainClock, tempMinC, tempMaxC, maxBft),
  ];

  return {
    horizon,
    headlineNl,
    sublineNl,
    tempMinC,
    tempMaxC,
    dryWindow,
    signals,
  };
}

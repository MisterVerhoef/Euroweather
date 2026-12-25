import type { WeatherConditions } from "./types";

export const FORECAST_HOUR_COUNT = 48;
export const AMSTERDAM_TZ = "Europe/Amsterdam";

export type HourlyDayGroup = {
  dayKey: string;
  dayLabel: string;
  hours: WeatherConditions[];
};

const amsterdamDateFmt = new Intl.DateTimeFormat("sv-SE", { timeZone: AMSTERDAM_TZ });
const amsterdamClockFmt = new Intl.DateTimeFormat("nl-NL", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: AMSTERDAM_TZ,
});
const amsterdamWeekdayLongFmt = new Intl.DateTimeFormat("nl-NL", {
  weekday: "long",
  timeZone: AMSTERDAM_TZ,
});
const amsterdamWeekdayShortFmt = new Intl.DateTimeFormat("nl-NL", {
  weekday: "short",
  timeZone: AMSTERDAM_TZ,
});

/** Local date key (YYYY-MM-DD) in Europe/Amsterdam for a Date. */
export function amsterdamDateKey(date: Date): string {
  return amsterdamDateFmt.format(date);
}

/** Date key from model local ISO time, e.g. 2026-11-19T14:00. */
export function hourLocalDateKey(time: string): string {
  const match = time.match(/^(\d{4}-\d{2}-\d{2})/);
  return match?.[1] ?? time.slice(0, 10);
}

export function formatHourlyClock(time: string): string {
  const match = time.match(/T(\d{2}:\d{2})/);
  if (match) {
    return match[1];
  }
  try {
    return amsterdamClockFmt.format(new Date(time));
  } catch {
    return "—";
  }
}

/** Vandaag / Morgen / weekday name (long, nl-NL). */
export function daySeparatorLabel(dayKey: string, reference: Date): string {
  const today = amsterdamDateKey(reference);
  if (dayKey === today) {
    return "Vandaag";
  }

  const tomorrow = new Date(reference.getTime() + 24 * 60 * 60 * 1000);
  if (dayKey === amsterdamDateKey(tomorrow)) {
    return "Morgen";
  }

  const midday = new Date(`${dayKey}T12:00:00`);
  return amsterdamWeekdayLongFmt.format(midday);
}

export function takeNextHours(
  hourly: WeatherConditions[],
  count: number = FORECAST_HOUR_COUNT,
): WeatherConditions[] {
  return hourly.slice(0, count);
}

/** Floor a local ISO timestamp (YYYY-MM-DDTHH:MM) to the start of its hour. */
export function floorToLocalHour(localIso: string): string | null {
  const match = localIso.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):\d{2}/);
  if (!match) {
    return null;
  }
  return `${match[1]}T${match[2]}:00`;
}

/**
 * Trim today's forecast so it begins `hoursBack` hours before the current hour
 * (clamped to 00:00 of the current day so yesterday is never pulled into "Vandaag").
 */
export function hourlyFromPreviousHour(
  hourly: WeatherConditions[],
  currentTime: string,
  hoursBack = 1,
): WeatherConditions[] {
  const floored = floorToLocalHour(currentTime);
  if (!floored || hourly.length === 0) {
    return hourly;
  }
  const match = floored.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):00$/);
  if (!match) {
    return hourly;
  }
  const todayKey = match[1];
  const currentHour = Number(match[2]);
  const startHour = Math.max(0, currentHour - Math.max(0, Math.floor(hoursBack)));
  const cutoff = `${todayKey}T${String(startHour).padStart(2, "0")}:00`;
  const filtered = hourly.filter((h) => h.time >= cutoff);
  return filtered.length > 0 ? filtered : hourly;
}

/** Chart/table boundary label: Vandaag, Morgen, or short weekday (Za, …). */
export function daySeparatorChartLabel(
  dayKey: string,
  reference: Date,
): string {
  const today = amsterdamDateKey(reference);
  if (dayKey === today) {
    return "Vandaag";
  }

  const tomorrow = new Date(reference.getTime() + 24 * 60 * 60 * 1000);
  if (dayKey === amsterdamDateKey(tomorrow)) {
    return "Morgen";
  }

  const midday = new Date(`${dayKey}T12:00:00`);
  const short = amsterdamWeekdayShortFmt.format(midday);
  const trimmed = short.replace(/\.$/u, "").trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function isThreeHourSlot(time: string): boolean {
  const match = time.match(/T(\d{2}):(\d{2})/);
  if (!match) {
    return true;
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return minute === 0 && hour % 3 === 0;
}

export function filterThreeHourSlots(
  hourly: WeatherConditions[],
): WeatherConditions[] {
  return hourly.filter((h) => isThreeHourSlot(h.time));
}

/**
 * 3-hourly forecast slots that always preserve the opening hour of the slice
 * (one hour back from the current hour) even when it does not fall on a 3-hour boundary.
 */
export function filterForecastThreeHourSlots(
  hourly: WeatherConditions[],
): WeatherConditions[] {
  if (hourly.length === 0) {
    return [];
  }
  return hourly.filter((h, index) => index === 0 || isThreeHourSlot(h.time));
}

export function chartSixHourTickIndices(hourly: WeatherConditions[]): number[] {
  return hourly.reduce<number[]>((indices, h, i) => {
    const match = h.time.match(/T(\d{2}):(\d{2})/);
    if (match && Number(match[2]) === 0 && Number(match[1]) % 6 === 0) {
      indices.push(i);
    }
    return indices;
  }, []);
}

export type DayBoundaryMarker = {
  index: number;
  dayKey: string;
  label: string;
};

export function chartDayBoundaryMarkers(
  hourly: WeatherConditions[],
  reference: Date = new Date(),
): DayBoundaryMarker[] {
  const markers: DayBoundaryMarker[] = [];
  for (let i = 1; i < hourly.length; i++) {
    const prevKey = hourLocalDateKey(hourly[i - 1]?.time ?? "");
    const key = hourLocalDateKey(hourly[i]?.time ?? "");
    if (key !== prevKey) {
      markers.push({
        index: i,
        dayKey: key,
        label: daySeparatorChartLabel(key, reference),
      });
    }
  }
  return markers;
}

export function groupHourlyByDay(
  hourly: WeatherConditions[],
  reference: Date = new Date(),
): HourlyDayGroup[] {
  const groups = new Map<string, WeatherConditions[]>();

  for (const hour of hourly) {
    const key = hourLocalDateKey(hour.time);
    const list = groups.get(key) ?? [];
    list.push(hour);
    groups.set(key, list);
  }

  return [...groups.entries()].map(([dayKey, hours]) => ({
    dayKey,
    dayLabel: daySeparatorLabel(dayKey, reference),
    hours,
  }));
}
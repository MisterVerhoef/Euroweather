import type { DailyForecast } from "./types";

export type SunPhase = "before-sunrise" | "daylight" | "after-sunset";

export type SunScheduleSummary = {
  sunriseClock: string;
  sunsetClock: string;
  daylightMinutes: number;
  daylightDurationNl: string;
  /** Clamped 0..1 progress from sunrise (0) to sunset (1). */
  progress: number;
  phase: SunPhase;
  statusNl: string;
};

/** Parses `HH:MM` from an ISO local timestamp (`YYYY-MM-DDTHH:MM`). */
function parseLocalMinutes(isoLocal: string | undefined): {
  clock: string;
  minutes: number;
} | null {
  if (!isoLocal) {
    return null;
  }
  const match = isoLocal.match(/T(\d{2}):(\d{2})/);
  if (!match) {
    return null;
  }
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(mins) ||
    hours < 0 ||
    hours > 23 ||
    mins < 0 ||
    mins > 59
  ) {
    return null;
  }
  return {
    clock: `${match[1]}:${match[2]}`,
    minutes: hours * 60 + mins,
  };
}

export function formatDurationNl(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) {
    return `${mins} min`;
  }
  if (mins === 0) {
    return `${hours}u`;
  }
  return `${hours}u ${mins}m`;
}

/**
 * Computes today's sunrise, sunset, daylight duration, and solar progress from
 * local Europe/Amsterdam ISO strings. Pure and timezone-deterministic.
 */
export function computeSunSchedule(
  currentTime: string,
  daily: readonly DailyForecast[] | null | undefined,
): SunScheduleSummary | null {
  if (!Array.isArray(daily) || daily.length === 0) {
    return null;
  }
  const currentDate = currentTime.slice(0, 10);
  const todayRow =
    daily.find((row) => row.date === currentDate) ?? daily[0];
  if (!todayRow?.sunrise || !todayRow?.sunset) {
    return null;
  }

  const sunrise = parseLocalMinutes(todayRow.sunrise);
  const sunset = parseLocalMinutes(todayRow.sunset);
  const now = parseLocalMinutes(currentTime);
  if (!sunrise || !sunset || !now) {
    return null;
  }

  const daylightMinutes = sunset.minutes - sunrise.minutes;
  if (daylightMinutes <= 0) {
    return null;
  }

  const daylightDurationNl = formatDurationNl(daylightMinutes);

  if (now.minutes < sunrise.minutes) {
    const untilRise = sunrise.minutes - now.minutes;
    return {
      sunriseClock: sunrise.clock,
      sunsetClock: sunset.clock,
      daylightMinutes,
      daylightDurationNl,
      progress: 0,
      phase: "before-sunrise",
      statusNl: `Zon op over ${formatDurationNl(untilRise)}`,
    };
  }

  if (now.minutes >= sunset.minutes) {
    return {
      sunriseClock: sunrise.clock,
      sunsetClock: sunset.clock,
      daylightMinutes,
      daylightDurationNl,
      progress: 1,
      phase: "after-sunset",
      statusNl: `Zon onder · ${daylightDurationNl} daglicht`,
    };
  }

  const elapsed = now.minutes - sunrise.minutes;
  const remaining = sunset.minutes - now.minutes;
  const progress = Math.min(1, Math.max(0, elapsed / daylightMinutes));

  return {
    sunriseClock: sunrise.clock,
    sunsetClock: sunset.clock,
    daylightMinutes,
    daylightDurationNl,
    progress,
    phase: "daylight",
    statusNl: `Nog ${formatDurationNl(remaining)} daglicht`,
  };
}

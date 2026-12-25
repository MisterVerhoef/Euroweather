import { AIR_PUBLIC_BASE } from "@/lib/air/constants";
import { createTtlCache } from "@/lib/air/ttl-cache";
import {
  buildOpenMeteoRequestUrl,
  fetchOpenMeteoJson,
} from "@/lib/http/open-meteo-client";

import { WEATHER_TIMEZONE } from "./constants";
import { WeatherUpstreamError } from "./errors";

export type UvLevel = "low" | "moderate" | "high" | "very-high" | "extreme";

export type UvBand = {
  level: UvLevel;
  label: string;
  color: string;
  advice: string;
};

export type UvIndexData = {
  /** Current UV index (0–11+). */
  current: number;
  /** Current clear-sky UV index if reported by CAMS. */
  clearSky: number | null;
  /** Peak UV index forecast for today. */
  maxToday: number;
  /** Local clock time (HH:MM) of today's UV peak, or null when peak is negligible. */
  maxTime: string | null;
  /** Local Europe/Amsterdam ISO timestamp (YYYY-MM-DDTHH:MM). */
  time: string;
};

export type OpenMeteoUvPayload = {
  current?: {
    time?: string;
    uv_index?: number | null;
    uv_index_clear_sky?: number | null;
  };
  hourly?: {
    time?: string[];
    uv_index?: (number | null)[];
  };
};

export const UV_SCALE_MAX = 11;
const UV_CACHE_TTL_MS = 30 * 60 * 1000;
const UV_STALE_IF_ERROR_MS = 6 * 60 * 60 * 1000;
const UV_FETCH_TIMEOUT_MS = 5000;

const uvCache = createTtlCache<UvIndexData | null>({
  ttlMs: UV_CACHE_TTL_MS,
  staleIfErrorMs: UV_STALE_IF_ERROR_MS,
});

/** Classify UV index into KNMI / WHO Zonkracht bands with Dutch advice. */
export function classifyUvIndex(uv: number): UvBand {
  const safe = Number.isFinite(uv) ? Math.max(0, uv) : 0;

  if (safe < 3) {
    return {
      level: "low",
      label: "Laag",
      color: "#2e9e6b",
      advice: "Geen zonbescherming nodig.",
    };
  }
  if (safe < 6) {
    return {
      level: "moderate",
      label: "Matig",
      color: "#d9a300",
      advice: "Bescherm je huid tussen 12:00 en 15:00 uur.",
    };
  }
  if (safe < 8) {
    return {
      level: "high",
      label: "Hoog",
      color: "#e67317",
      advice: "Smeer je in met SPF 30+ en zoek rond de middag schaduw.",
    };
  }
  if (safe < 11) {
    return {
      level: "very-high",
      label: "Zeer hoog",
      color: "#d42b2b",
      advice: "Extra bescherming nodig: SPF 30+, zonnebril en hoed.",
    };
  }
  return {
    level: "extreme",
    label: "Extreem",
    color: "#8034b8",
    advice: "Vermijd de zon midden op de dag en blijf in de schaduw.",
  };
}

/** Map a UV index value onto a 0–100% scale position clamped to 0..11+. */
export function uvMarkerPercent(uv: number): number {
  if (!Number.isFinite(uv) || uv <= 0) {
    return 0;
  }
  const clamped = Math.min(UV_SCALE_MAX, uv);
  return Math.round((clamped / UV_SCALE_MAX) * 1000) / 10;
}

/** Build the Open-Meteo Air Quality / CAMS URL for UV index data. */
export function buildUvIndexUrl(lat: number, lon: number): string {
  return buildOpenMeteoRequestUrl(
    {
      latitude: lat.toFixed(4),
      longitude: lon.toFixed(4),
      current: "uv_index,uv_index_clear_sky",
      hourly: "uv_index",
      forecast_days: "1",
      timezone: WEATHER_TIMEZONE,
    },
    AIR_PUBLIC_BASE,
  );
}

/** Parse and normalize an Open-Meteo UV payload into UvIndexData. */
export function mapUvPayload(payload: OpenMeteoUvPayload): UvIndexData | null {
  const rawCurrent = payload.current?.uv_index;
  if (typeof rawCurrent !== "number" || !Number.isFinite(rawCurrent)) {
    return null;
  }

  const current = Math.max(0, rawCurrent);
  const rawClearSky = payload.current?.uv_index_clear_sky;
  const clearSky =
    typeof rawClearSky === "number" && Number.isFinite(rawClearSky)
      ? Math.max(0, rawClearSky)
      : null;

  const time =
    typeof payload.current?.time === "string" ? payload.current.time : "";
  const todayPrefix = time.length >= 10 ? time.slice(0, 10) : null;

  let maxToday = current;
  let maxTime: string | null =
    current >= 0.05 && time.length >= 16 ? time.slice(11, 16) : null;

  const hourlyTimes = payload.hourly?.time ?? [];
  const hourlyUv = payload.hourly?.uv_index ?? [];
  const len = Math.min(hourlyTimes.length, hourlyUv.length);

  for (let i = 0; i < len; i++) {
    const slotTime = hourlyTimes[i];
    const slotUv = hourlyUv[i];
    if (
      typeof slotTime !== "string" ||
      typeof slotUv !== "number" ||
      !Number.isFinite(slotUv)
    ) {
      continue;
    }
    if (todayPrefix && !slotTime.startsWith(todayPrefix)) {
      continue;
    }
    const clampedUv = Math.max(0, slotUv);
    if (clampedUv > maxToday) {
      maxToday = clampedUv;
      maxTime = slotTime.length >= 16 ? slotTime.slice(11, 16) : null;
    }
  }

  if (maxToday < 0.05) {
    maxTime = null;
  }

  return {
    current,
    clearSky,
    maxToday,
    maxTime,
    time,
  };
}

/**
 * Fetch current and daily-peak UV index from Open-Meteo CAMS.
 * Cached in-process; never throws so the primary forecast stays resilient.
 */
export async function getUvIndexSafe(
  lat: number,
  lon: number,
): Promise<UvIndexData | null> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  try {
    return await uvCache.get(key, async () => {
      const url = buildUvIndexUrl(lat, lon);
      const payload = await fetchOpenMeteoJson<
        OpenMeteoUvPayload,
        WeatherUpstreamError
      >(
        url,
        UV_FETCH_TIMEOUT_MS,
        (code, httpStatus, message) =>
          new WeatherUpstreamError(code, httpStatus, message),
        "Open-Meteo UV",
      );
      return mapUvPayload(payload);
    });
  } catch {
    return null;
  }
}

export function clearUvIndexCacheForTests(): void {
  uvCache.clear();
}

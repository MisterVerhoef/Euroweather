import {
  buildOpenMeteoRequestUrl,
  fetchOpenMeteoJson,
} from "@/lib/http/open-meteo-client";
import { WEATHER_TIMEZONE } from "@/lib/weather/constants";
import { WeatherUpstreamError } from "@/lib/weather/errors";
import { roundCoordinate } from "@/lib/weather/validation";

import {
  ENSEMBLE_DAILY_PARAMS,
  ENSEMBLE_FETCH_TIMEOUT_MS,
  ENSEMBLE_FORECAST_DAYS,
  ENSEMBLE_HIGH_PERCENTILE,
  ENSEMBLE_LOW_PERCENTILE,
  ENSEMBLE_MIN_MEMBERS,
  ENSEMBLE_MODEL,
  ENSEMBLE_PUBLIC_BASE,
  PRECIPITATION_CHANCE_THRESHOLD_MM,
} from "./constants";
import {
  collectMemberValues,
  percentile,
  precipitationChancePercent,
} from "./percentiles";
import type {
  EnsembleDaySpread,
  EnsembleSpreadOk,
  EnsembleSpreadResponse,
  OpenMeteoEnsemblePayload,
} from "./types";

export function buildEnsembleUrl(latitude: number, longitude: number): string {
  return buildOpenMeteoRequestUrl(
    {
      latitude: String(latitude),
      longitude: String(longitude),
      models: ENSEMBLE_MODEL,
      timezone: WEATHER_TIMEZONE,
      forecast_days: String(ENSEMBLE_FORECAST_DAYS),
      daily: ENSEMBLE_DAILY_PARAMS.join(","),
    },
    ENSEMBLE_PUBLIC_BASE,
  );
}

export function mapEnsemblePayload(
  payload: OpenMeteoEnsemblePayload,
  retrievedAt: string,
): EnsembleSpreadOk {
  const daily = payload.daily;
  const times = daily?.time;
  if (!daily || !times?.length) {
    throw new WeatherUpstreamError(
      "upstream_error",
      502,
      "Incomplete ensemble forecast",
    );
  }

  const days: EnsembleDaySpread[] = [];
  for (let i = 0; i < times.length; i++) {
    const date = times[i];
    if (!date) {
      continue;
    }
    const mins = collectMemberValues(daily, "temperature_2m_min", i);
    const maxs = collectMemberValues(daily, "temperature_2m_max", i);
    const precips = collectMemberValues(daily, "precipitation_sum", i);
    if (
      mins.length < ENSEMBLE_MIN_MEMBERS ||
      maxs.length < ENSEMBLE_MIN_MEMBERS ||
      precips.length < ENSEMBLE_MIN_MEMBERS
    ) {
      continue;
    }
    const temperatureLow = percentile(mins, ENSEMBLE_LOW_PERCENTILE);
    const temperatureHigh = percentile(maxs, ENSEMBLE_HIGH_PERCENTILE);
    const precipitationLow = percentile(precips, ENSEMBLE_LOW_PERCENTILE);
    const precipitationHigh = percentile(precips, ENSEMBLE_HIGH_PERCENTILE);
    const precipitationChance = precipitationChancePercent(
      precips,
      PRECIPITATION_CHANCE_THRESHOLD_MM,
    );
    if (
      temperatureLow == null ||
      temperatureHigh == null ||
      precipitationLow == null ||
      precipitationHigh == null ||
      precipitationChance == null
    ) {
      continue;
    }
    days.push({
      date,
      temperatureLow,
      temperatureHigh: Math.max(temperatureHigh, temperatureLow),
      precipitationChance,
      precipitationLow,
      precipitationHigh: Math.max(precipitationHigh, precipitationLow),
    });
  }

  if (days.length === 0) {
    throw new WeatherUpstreamError(
      "upstream_error",
      502,
      "Incomplete ensemble forecast",
    );
  }

  return {
    status: "ok",
    days,
    source: {
      provider: "open-meteo",
      model: ENSEMBLE_MODEL,
      retrievedAt,
    },
  };
}

async function fetchEnsembleSpread(
  latitude: number,
  longitude: number,
): Promise<EnsembleSpreadOk> {
  const retrievedAt = new Date().toISOString();
  const payload = await fetchOpenMeteoJson<OpenMeteoEnsemblePayload, WeatherUpstreamError>(
    buildEnsembleUrl(latitude, longitude),
    ENSEMBLE_FETCH_TIMEOUT_MS,
    (code, status, message) => new WeatherUpstreamError(code, status, message),
    "Ensemble",
  );
  return mapEnsemblePayload(payload, retrievedAt);
}

export async function getEnsembleSpread(
  lat: number,
  lon: number,
): Promise<EnsembleSpreadOk> {
  const latitude = roundCoordinate(lat);
  const longitude = roundCoordinate(lon);
  return fetchEnsembleSpread(latitude, longitude);
}

/**
 * Same as getEnsembleSpread, but never throws: the weather forecast can
 * still be shown without a spread band.
 */
export async function getEnsembleSpreadSafe(
  lat: number,
  lon: number,
): Promise<EnsembleSpreadResponse> {
  try {
    return await getEnsembleSpread(lat, lon);
  } catch {
    return { status: "unavailable" };
  }
}

/** Exposed for unit tests. */
export async function fetchEnsembleSpreadForTests(
  lat: number,
  lon: number,
): Promise<EnsembleSpreadOk> {
  return fetchEnsembleSpread(roundCoordinate(lat), roundCoordinate(lon));
}

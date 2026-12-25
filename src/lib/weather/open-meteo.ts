import {
  buildOpenMeteoRequestUrl,
  fetchOpenMeteoJson,
} from "@/lib/http/open-meteo-client";
import type { RegionScope } from "@/lib/region/constants";
import {
  CURRENT_PARAMS,
  DAILY_PARAMS,
  FETCH_TIMEOUT_MS,
  FORECAST_DAYS,
  FORECAST_MINUTELY_15_STEPS,
  HOURLY_PARAMS,
  MINUTELY_15_PARAMS,
  WEATHER_TIMEZONE,
} from "./constants";
import { WeatherUpstreamError } from "./errors";
import { resolveRegionalForecastModel } from "./model-router";
import { modelSwitchAtFromCurrent } from "./seamless";
import type {
  DailyForecast,
  OpenMeteoForecastPayload,
  PrecipitationSlot,
  WeatherConditions,
  WeatherForecastResponse,
} from "./types";
import { roundCoordinate } from "./validation";
import { resolveDailyWeatherCode, resolveWeatherCode } from "./weather-code";

/** `isDay` only when Open-Meteo sent a valid is_day (0/1). */
function dayFlag(value: number | null | undefined): { isDay?: boolean } {
  return value === 0 || value === 1 ? { isDay: value === 1 } : {};
}

function requireNumber(value: number | null | undefined, field: string): number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    throw new WeatherUpstreamError(
      "upstream_error",
      502,
      `Missing or invalid upstream field: ${field}`,
    );
  }
  return value;
}

function requireString(value: string | undefined, field: string): string {
  if (!value) {
    throw new WeatherUpstreamError(
      "upstream_error",
      502,
      `Missing upstream field: ${field}`,
    );
  }
  return value;
}

export function buildOpenMeteoUrl(
  latitude: number,
  longitude: number,
  region: RegionScope = "nl",
): string {
  const selection = resolveRegionalForecastModel(latitude, longitude, region);
  return buildOpenMeteoRequestUrl({
    latitude: String(latitude),
    longitude: String(longitude),
    models: selection.model,
    timezone: WEATHER_TIMEZONE,
    forecast_days: String(FORECAST_DAYS),
    wind_speed_unit: "kmh",
    current: CURRENT_PARAMS.join(","),
    hourly: HOURLY_PARAMS.join(","),
    daily: DAILY_PARAMS.join(","),
    minutely_15: MINUTELY_15_PARAMS.join(","),
    forecast_minutely_15: String(FORECAST_MINUTELY_15_STEPS),
  });
}

export function mapOpenMeteoPayload(
  payload: OpenMeteoForecastPayload,
  latitude: number,
  longitude: number,
  retrievedAt: string,
  region: RegionScope = "nl",
): WeatherForecastResponse {
  const selection = resolveRegionalForecastModel(latitude, longitude, region);
  const current = payload.current;
  const hourly = payload.hourly;

  if (!current || !hourly?.time?.length) {
    throw new WeatherUpstreamError("upstream_error", 502, "Incomplete forecast");
  }

  const hourlyRows: WeatherConditions[] = [];
  for (let i = 0; i < hourly.time.length; i++) {
    const temperature = hourly.temperature_2m?.[i];
    const precipitationRaw = hourly.precipitation?.[i];
    const windSpeed = hourly.wind_speed_10m?.[i];
    const windDirection = hourly.wind_direction_10m?.[i];
    const cloudCoverRaw = hourly.cloud_cover?.[i];
    if (
      temperature == null ||
      precipitationRaw == null ||
      windSpeed == null ||
      windDirection == null ||
      cloudCoverRaw == null
    ) {
      continue;
    }
    const precipitation = requireNumber(precipitationRaw, "precipitation");
    const cloudCover = requireNumber(cloudCoverRaw, "cloud_cover");
    hourlyRows.push({
      time: requireString(hourly.time[i], `hourly.time[${i}]`),
      temperature2m: temperature,
      precipitation,
      windSpeed10m: windSpeed,
      windDirection10m: windDirection,
      cloudCover,
      weatherCode: resolveWeatherCode(
        hourly.weather_code?.[i] ?? undefined,
        precipitation,
        cloudCover,
      ),
      ...dayFlag(hourly.is_day?.[i]),
    });
  }

  if (hourlyRows.length === 0) {
    throw new WeatherUpstreamError("upstream_error", 502, "Incomplete forecast");
  }

  const dailyRows: DailyForecast[] = [];
  const daily = payload.daily;
  if (daily?.time?.length) {
    for (let i = 0; i < daily.time.length; i++) {
      const temperatureMax = daily.temperature_2m_max?.[i];
      const temperatureMin = daily.temperature_2m_min?.[i];
      const precipitationSum = daily.precipitation_sum?.[i];
      const windSpeedMax = daily.wind_speed_10m_max?.[i];
      const windDirectionDominant = daily.wind_direction_10m_dominant?.[i];
      if (
        temperatureMax == null ||
        temperatureMin == null ||
        precipitationSum == null ||
        windSpeedMax == null ||
        windDirectionDominant == null
      ) {
        continue;
      }
      const sunrise = daily.sunrise?.[i];
      const sunset = daily.sunset?.[i];
      dailyRows.push({
        date: requireString(daily.time[i], `daily.time[${i}]`),
        temperatureMin,
        temperatureMax,
        precipitationSum,
        windSpeedMax,
        windDirectionDominant,
        weatherCode: resolveDailyWeatherCode(
          daily.weather_code?.[i],
          precipitationSum,
        ),
        ...(typeof sunrise === "string" && sunrise.length > 0 ? { sunrise } : {}),
        ...(typeof sunset === "string" && sunset.length > 0 ? { sunset } : {}),
      });
    }
  }

  const currentPrecipitation = requireNumber(
    current.precipitation,
    "precipitation",
  );
  const currentCloudCover = requireNumber(current.cloud_cover, "cloud_cover");

  const precipitation2h: PrecipitationSlot[] = [];
  const minutely15 = payload.minutely_15;
  if (minutely15?.time?.length) {
    const limit = Math.min(minutely15.time.length, FORECAST_MINUTELY_15_STEPS);
    for (let i = 0; i < limit; i++) {
      const time = minutely15.time[i];
      const value = minutely15.precipitation?.[i];
      if (!time || value == null || !Number.isFinite(value)) {
        continue;
      }
      precipitation2h.push({
        time,
        precipitationMm: Math.max(0, value),
      });
    }
  }

  return {
    location: {
      latitude: payload.latitude ?? latitude,
      longitude: payload.longitude ?? longitude,
      timezone: WEATHER_TIMEZONE,
    },
    current: {
      time: requireString(current.time, "current.time"),
      temperature2m: requireNumber(current.temperature_2m, "temperature_2m"),
      ...(typeof current.apparent_temperature === "number" &&
      Number.isFinite(current.apparent_temperature)
        ? { apparentTemperature: current.apparent_temperature }
        : {}),
      ...(typeof current.relative_humidity_2m === "number" &&
      Number.isFinite(current.relative_humidity_2m)
        ? { relativeHumidity2m: Math.min(100, Math.max(0, current.relative_humidity_2m)) }
        : {}),
      precipitation: currentPrecipitation,
      windSpeed10m: requireNumber(current.wind_speed_10m, "wind_speed_10m"),
      windDirection10m: requireNumber(
        current.wind_direction_10m,
        "wind_direction_10m",
      ),
      cloudCover: currentCloudCover,
      weatherCode: resolveWeatherCode(
        current.weather_code,
        currentPrecipitation,
        currentCloudCover,
      ),
      ...dayFlag(current.is_day),
    },
    hourly: hourlyRows,
    ...(precipitation2h.length > 0 ? { precipitation2h } : {}),
    daily: dailyRows,
    modelSwitchAt: modelSwitchAtFromCurrent(requireString(current.time, "current.time")),
    source: {
      provider: "open-meteo",
      model: selection.model,
      retrievedAt,
      primaryLabel: selection.primaryLabel,
      primaryResolution: selection.primaryResolution,
      secondaryLabel: selection.secondaryLabel,
      secondaryResolution: selection.secondaryResolution,
      regionLabel: selection.regionLabel,
    },
  };
}

async function fetchOpenMeteoForecast(
  latitude: number,
  longitude: number,
  region: RegionScope = "nl",
): Promise<WeatherForecastResponse> {
  const retrievedAt = new Date().toISOString();
  const payload = await fetchOpenMeteoJson<OpenMeteoForecastPayload, WeatherUpstreamError>(
    buildOpenMeteoUrl(latitude, longitude, region),
    FETCH_TIMEOUT_MS,
    (code, status, message) => new WeatherUpstreamError(code, status, message),
  );
  return mapOpenMeteoPayload(payload, latitude, longitude, retrievedAt, region);
}

export async function getWeatherForecast(
  lat: number,
  lon: number,
  region: RegionScope = "nl",
): Promise<WeatherForecastResponse> {
  const latitude = roundCoordinate(lat);
  const longitude = roundCoordinate(lon);
  return fetchOpenMeteoForecast(latitude, longitude, region);
}

/** Exposed for unit tests. */
export async function fetchWeatherForecastForTests(
  lat: number,
  lon: number,
  region: RegionScope = "nl",
): Promise<WeatherForecastResponse> {
  return fetchOpenMeteoForecast(roundCoordinate(lat), roundCoordinate(lon), region);
}
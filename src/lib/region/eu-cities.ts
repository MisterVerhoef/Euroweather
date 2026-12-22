import { fetchOpenMeteoJson } from "@/lib/http/open-meteo-client";
import { EU_FEATURED_CITIES } from "@/lib/region/constants";
import { resolveWeatherCode } from "@/lib/weather/weather-code";

export type EuCityWeather = {
  id: string;
  name: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  temperature2m: number;
  windSpeed10m: number;
  windDirection10m: number;
  weatherCode: number;
  isDay: boolean;
};

export type EuCitiesResponse = {
  cities: EuCityWeather[];
  retrievedAt: string;
};

type OpenMeteoBatchItem = {
  latitude?: number;
  longitude?: number;
  current?: {
    temperature_2m?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    weather_code?: number;
    is_day?: number;
  };
};

const EU_CITIES_CACHE_MS = 10 * 60 * 1000;
const EU_CITIES_TIMEOUT_MS = 10_000;

let cached: { value: EuCitiesResponse; expiresAt: number } | null = null;

export function buildEuCitiesOpenMeteoUrl(): string {
  const params = new URLSearchParams({
    latitude: EU_FEATURED_CITIES.map((c) => String(c.latitude)).join(","),
    longitude: EU_FEATURED_CITIES.map((c) => String(c.longitude)).join(","),
    current: "temperature_2m,weather_code,wind_speed_10m,wind_direction_10m,is_day",
    wind_speed_unit: "kmh",
    timezone: "Europe/Amsterdam",
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

export async function getEuCitiesWeather(): Promise<EuCitiesResponse> {
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const raw = await fetchOpenMeteoJson<OpenMeteoBatchItem | OpenMeteoBatchItem[], Error>(
    buildEuCitiesOpenMeteoUrl(),
    EU_CITIES_TIMEOUT_MS,
    (_code, _status, message) => new Error(message),
  );

  const items = Array.isArray(raw) ? raw : [raw];
  const cities: EuCityWeather[] = [];

  for (let i = 0; i < EU_FEATURED_CITIES.length; i += 1) {
    const spec = EU_FEATURED_CITIES[i]!;
    const current = items[i]?.current;
    if (
      !current ||
      typeof current.temperature_2m !== "number" ||
      !Number.isFinite(current.temperature_2m)
    ) {
      continue;
    }
    const windSpeed10m =
      typeof current.wind_speed_10m === "number" && Number.isFinite(current.wind_speed_10m)
        ? current.wind_speed_10m
        : 0;
    const windDirection10m =
      typeof current.wind_direction_10m === "number" && Number.isFinite(current.wind_direction_10m)
        ? current.wind_direction_10m
        : 0;
    cities.push({
      id: spec.id,
      name: spec.name,
      countryCode: spec.countryCode,
      latitude: spec.latitude,
      longitude: spec.longitude,
      temperature2m: current.temperature_2m,
      windSpeed10m,
      windDirection10m,
      weatherCode: resolveWeatherCode(current.weather_code, 0, 50),
      isDay: current.is_day !== 0,
    });
  }

  const value: EuCitiesResponse = {
    cities,
    retrievedAt: new Date().toISOString(),
  };

  if (cities.length > 0) {
    cached = { value, expiresAt: now + EU_CITIES_CACHE_MS };
  }
  return value;
}

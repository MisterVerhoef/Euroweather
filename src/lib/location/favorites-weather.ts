import { quantizeCoordForCache } from "@/lib/http/coord-cache-key";
import { fetchOpenMeteoJson } from "@/lib/http/open-meteo-client";
import { resolveWeatherCode } from "@/lib/weather/weather-code";

export const MAX_FAVORITE_WEATHER_BATCH = 12;
const FAVORITES_WEATHER_TIMEOUT_MS = 8_000;

export type FavoriteCoord = {
  key: string;
  latitude: number;
  longitude: number;
};

export type FavoriteWeatherItem = {
  key: string;
  temperature2m: number;
  apparentTemperature?: number;
  weatherCode: number;
  isDay: boolean;
};

export type FavoritesWeatherResponse = {
  items: FavoriteWeatherItem[];
  retrievedAt: string;
};

type OpenMeteoFavoriteBatchEntry = {
  current?: {
    temperature_2m?: number | null;
    apparent_temperature?: number | null;
    weather_code?: number | null;
    is_day?: number | null;
  };
};

export function favoriteWeatherKey(latitude: number, longitude: number): string {
  return `${quantizeCoordForCache(latitude)},${quantizeCoordForCache(longitude)}`;
}

/**
 * Builds a canonical, sorted, deduplicated `coords` query value from favorite places.
 * Sorting ensures identical favorite sets hit the same Vercel Edge CDN cache key.
 */
export function serializeFavoriteCoordsParam(
  places: readonly { latitude: number; longitude: number }[],
): string {
  const uniqueKeys = new Set<string>();
  for (const place of places) {
    if (uniqueKeys.size >= MAX_FAVORITE_WEATHER_BATCH) {
      break;
    }
    if (!Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) {
      continue;
    }
    uniqueKeys.add(favoriteWeatherKey(place.latitude, place.longitude));
  }
  return Array.from(uniqueKeys).sort().join(";");
}

/**
 * Parses `coords=lat1,lon1;lat2,lon2` into validated, quantized, deduplicated coordinates.
 */
export function parseFavoriteCoordsParam(
  raw: string | null,
): { ok: true; coords: FavoriteCoord[] } | { ok: false; message: string } {
  if (!raw || !raw.trim()) {
    return { ok: false, message: "Missing coords parameter." };
  }

  const parts = raw
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0 || parts.length > MAX_FAVORITE_WEATHER_BATCH) {
    return {
      ok: false,
      message: `Provide between 1 and ${MAX_FAVORITE_WEATHER_BATCH} coordinate pairs.`,
    };
  }

  const seen = new Set<string>();
  const coords: FavoriteCoord[] = [];

  for (const part of parts) {
    const pieces = part.split(",");
    if (pieces.length !== 2) {
      return { ok: false, message: "Invalid coordinate pair format." };
    }
    const lat = Number(pieces[0]);
    const lon = Number(pieces[1]);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      return { ok: false, message: "Coordinate out of valid range." };
    }
    const key = favoriteWeatherKey(lat, lon);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const [qLat, qLon] = key.split(",").map(Number);
    coords.push({ key, latitude: qLat, longitude: qLon });
  }

  return { ok: true, coords };
}

export function buildFavoritesOpenMeteoUrl(coords: readonly FavoriteCoord[]): string {
  const params = new URLSearchParams({
    latitude: coords.map((c) => quantizeCoordForCache(c.latitude)).join(","),
    longitude: coords.map((c) => quantizeCoordForCache(c.longitude)).join(","),
    current: "temperature_2m,apparent_temperature,weather_code,is_day",
    timezone: "Europe/Amsterdam",
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

export function mapFavoritesOpenMeteoPayload(
  coords: readonly FavoriteCoord[],
  raw: OpenMeteoFavoriteBatchEntry | OpenMeteoFavoriteBatchEntry[],
): FavoriteWeatherItem[] {
  const entries = Array.isArray(raw) ? raw : [raw];
  const items: FavoriteWeatherItem[] = [];

  for (let i = 0; i < coords.length; i += 1) {
    const coord = coords[i];
    const current = entries[i]?.current;
    if (
      !coord ||
      !current ||
      typeof current.temperature_2m !== "number" ||
      !Number.isFinite(current.temperature_2m)
    ) {
      continue;
    }
    items.push({
      key: coord.key,
      temperature2m: current.temperature_2m,
      ...(typeof current.apparent_temperature === "number" &&
      Number.isFinite(current.apparent_temperature)
        ? { apparentTemperature: current.apparent_temperature }
        : {}),
      weatherCode: resolveWeatherCode(current.weather_code ?? undefined, 0, 50),
      isDay: current.is_day !== 0,
    });
  }

  return items;
}

export async function getFavoritesWeather(
  coords: readonly FavoriteCoord[],
): Promise<FavoritesWeatherResponse> {
  const raw = await fetchOpenMeteoJson<
    OpenMeteoFavoriteBatchEntry | OpenMeteoFavoriteBatchEntry[],
    Error
  >(
    buildFavoritesOpenMeteoUrl(coords),
    FAVORITES_WEATHER_TIMEOUT_MS,
    (_code, _status, message) => new Error(message),
  );

  return {
    items: mapFavoritesOpenMeteoPayload(coords, raw),
    retrievedAt: new Date().toISOString(),
  };
}

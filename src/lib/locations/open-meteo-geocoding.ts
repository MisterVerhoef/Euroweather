import { upstreamFetch } from "@/lib/http/upstream-fetch";
import { isInEuDomain } from "@/lib/region/constants";
import { LocationUpstreamError } from "@/lib/locations/errors";
import type { LocationSuggestion, ResolvedLocation } from "@/lib/locations/types";

const OPEN_METEO_GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const GEOCODING_TIMEOUT_MS = 8_000;

export const EU_LOCATION_ID_PREFIX = "eu:";

type OpenMeteoGeocodeResult = {
  id?: number;
  name?: string;
  latitude?: number;
  longitude?: number;
  country?: string;
  country_code?: string;
  admin1?: string;
};

type OpenMeteoGeocodePayload = {
  results?: OpenMeteoGeocodeResult[];
};

export function encodeEuLocationId(
  name: string,
  latitude: number,
  longitude: number,
  countryCode: string,
): string {
  const lat = Math.round(latitude * 10000) / 10000;
  const lon = Math.round(longitude * 10000) / 10000;
  return `${EU_LOCATION_ID_PREFIX}${lat},${lon}:${countryCode.toUpperCase()}:${encodeURIComponent(name)}`;
}

export function decodeEuLocationId(id: string): ResolvedLocation | null {
  if (!id.startsWith(EU_LOCATION_ID_PREFIX)) {
    return null;
  }
  const body = id.slice(EU_LOCATION_ID_PREFIX.length);
  const firstColon = body.indexOf(":");
  if (firstColon === -1) {
    return null;
  }
  const coords = body.slice(0, firstColon);
  const rest = body.slice(firstColon + 1);
  const secondColon = rest.indexOf(":");
  if (secondColon === -1) {
    return null;
  }
  const countryCode = rest.slice(0, secondColon);
  const rawName = rest.slice(secondColon + 1);
  const [latStr, lonStr] = coords.split(",");
  const latitude = Number(latStr);
  const longitude = Number(lonStr);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !isInEuDomain(latitude, longitude)) {
    return null;
  }
  let name: string;
  try {
    name = decodeURIComponent(rawName).trim();
  } catch {
    return null;
  }
  if (!name) {
    return null;
  }
  const label = countryCode ? `${name}, ${countryCode}` : name;
  return {
    id,
    name,
    label,
    latitude,
    longitude,
  };
}

export async function getEuropeanLocationSuggestions(
  query: string,
): Promise<LocationSuggestion[]> {
  const url = new URL(OPEN_METEO_GEOCODING_URL);
  url.searchParams.set("name", query);
  url.searchParams.set("count", "12");
  url.searchParams.set("language", "nl");
  url.searchParams.set("format", "json");

  let response: Response;
  try {
    response = await upstreamFetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(GEOCODING_TIMEOUT_MS),
    });
  } catch {
    throw new LocationUpstreamError("upstream_error", 503, "Geocoding request failed");
  }

  if (!response.ok) {
    throw new LocationUpstreamError("upstream_error", 503, `Geocoding HTTP ${response.status}`);
  }

  const payload = (await response.json()) as OpenMeteoGeocodePayload;
  const rows = payload.results ?? [];
  const results: LocationSuggestion[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    if (
      !row.name ||
      typeof row.latitude !== "number" ||
      typeof row.longitude !== "number" ||
      !isInEuDomain(row.latitude, row.longitude)
    ) {
      continue;
    }
    const countryCode = (row.country_code ?? "").toUpperCase();
    const dedupeKey = `${row.name.toLowerCase()}|${countryCode}|${Math.round(row.latitude * 10)}`;
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);

    const subtitleParts = [row.admin1, row.country ?? countryCode].filter(
      (part): part is string => Boolean(part && part !== row.name),
    );
    const subtitle = subtitleParts.join(", ");
    results.push({
      id: encodeEuLocationId(row.name, row.latitude, row.longitude, countryCode || "EU"),
      label: countryCode ? `${row.name}, ${countryCode}` : row.name,
      name: row.name,
      subtitle,
      type: "stad",
    });
    if (results.length >= 8) {
      break;
    }
  }

  return results;
}

import { unstable_cache } from "next/cache";

import {
  asNumberList,
  buildOpenMeteoRequestUrl,
  extractUnixIsoTimes,
  fetchOpenMeteoJson,
  normalizeMultiLocationRows,
} from "@/lib/http/open-meteo-client";
import { UpstreamError } from "@/lib/http/upstream-error";
import { buildModelGridCoordinates, type GridCoordinate } from "@/lib/model-grid/grid";

import {
  ATMOSPHERE_BOUNDS,
  ATMOSPHERE_CACHE_SECONDS,
  ATMOSPHERE_FETCH_TIMEOUT_MS,
  ATMOSPHERE_FORECAST_HOURS,
  ATMOSPHERE_HEIGHT_LEVELS,
  ATMOSPHERE_LEVELS,
  ATMOSPHERE_PRESSURE_LEVELS,
  ATMOSPHERE_STEP_LAT,
  ATMOSPHERE_STEP_LON,
  EUROPE_ATMOSPHERE_MODEL,
  NL_ATMOSPHERE_MODEL,
  atmosphereFieldPrefix,
  atmosphereHourlyFields,
  type AtmosphereLevel,
} from "./constants";
import type {
  AtmosphereErrorCode,
  AtmospherePoint,
  AtmospherePointSeries,
  AtmosphereResponse,
} from "./types";

export class AtmosphereUpstreamError extends UpstreamError<AtmosphereErrorCode> {
  constructor(code: AtmosphereErrorCode, httpStatus: number, message?: string) {
    super(code, httpStatus, message);
    this.name = "AtmosphereUpstreamError";
  }
}

const makeError = (code: AtmosphereErrorCode, status: number, message?: string) =>
  new AtmosphereUpstreamError(code, status, message);

type OpenMeteoHourly = Record<string, (number | null)[] | number[] | undefined>;
type OpenMeteoLocationPayload = { hourly?: OpenMeteoHourly };

export function buildAtmosphereGridCoordinates(): GridCoordinate[] {
  return buildModelGridCoordinates(ATMOSPHERE_BOUNDS, ATMOSPHERE_STEP_LAT, ATMOSPHERE_STEP_LON);
}

export function buildAtmosphereUrl(
  points: GridCoordinate[],
  model: AtmosphereLevel["model"],
): string {
  return buildOpenMeteoRequestUrl({
    latitude: points.map((point) => point.latitude.toFixed(2)).join(","),
    longitude: points.map((point) => point.longitude.toFixed(2)).join(","),
    models: model,
    hourly: atmosphereHourlyFields(model),
    forecast_hours: String(ATMOSPHERE_FORECAST_HOURS),
    timezone: "GMT",
    timeformat: "unixtime",
  });
}

function seriesForLevel(
  hourly: OpenMeteoHourly | undefined,
  level: AtmosphereLevel,
  hourCount: number,
): AtmospherePointSeries {
  const prefix = atmosphereFieldPrefix(level);
  const temperature = asNumberList(hourly?.[`temperature_${prefix}`]);
  const windSpeed = asNumberList(hourly?.[`wind_speed_${prefix}`]);
  const windDirection = asNumberList(hourly?.[`wind_direction_${prefix}`]);
  const round1 = (list: (number | null)[]) =>
    Array.from({ length: hourCount }, (_, hour) => {
      const value = list[hour];
      return value == null ? null : Math.round(value * 10) / 10;
    });
  return {
    temperatureC: round1(temperature),
    windSpeedKmh: round1(windSpeed),
    windDirectionDeg: Array.from({ length: hourCount }, (_, hour) => {
      const value = windDirection[hour];
      return value == null ? null : Math.round(value);
    }),
  };
}

export function mapAtmospherePayload(
  nlPayload: unknown,
  europePayload: unknown,
  points: GridCoordinate[],
  retrievedAt: string,
): AtmosphereResponse {
  const nlRows = normalizeMultiLocationRows<OpenMeteoLocationPayload, AtmosphereUpstreamError>(
    nlPayload,
    points.length,
    makeError,
    "NL locations",
  );
  const europeRows = normalizeMultiLocationRows<OpenMeteoLocationPayload, AtmosphereUpstreamError>(
    europePayload,
    points.length,
    makeError,
    "Europe locations",
  );
  const times = extractUnixIsoTimes(
    (nlRows[0]?.hourly?.time ?? europeRows[0]?.hourly?.time) as number[] | undefined,
    makeError,
  );

  const mapped: AtmospherePoint[] = points.map((point, index) => {
    const levels: Record<string, AtmospherePointSeries> = {};
    for (const level of ATMOSPHERE_HEIGHT_LEVELS) {
      levels[level.id] = seriesForLevel(nlRows[index]?.hourly, level, times.length);
    }
    for (const level of ATMOSPHERE_PRESSURE_LEVELS) {
      levels[level.id] = seriesForLevel(europeRows[index]?.hourly, level, times.length);
    }
    return { id: point.id, latitude: point.latitude, longitude: point.longitude, levels };
  });

  return {
    times,
    levels: ATMOSPHERE_LEVELS.map((level) => ({
      id: level.id,
      kind: level.kind,
      model: level.model,
      resolutionKm: level.resolutionKm,
      heightM: level.heightM,
      shortLabel: level.shortLabel,
      domainLabel: level.domainLabel,
      ...(level.kind === "pressure" ? { pressureHpa: level.pressureHpa } : {}),
    })),
    points: mapped,
    source: {
      provider: "open-meteo",
      models: [NL_ATMOSPHERE_MODEL, EUROPE_ATMOSPHERE_MODEL],
      retrievedAt,
    },
  };
}

async function fetchAtmosphere(): Promise<AtmosphereResponse> {
  const points = buildAtmosphereGridCoordinates();
  const retrievedAt = new Date().toISOString();
  const [nlPayload, europePayload] = await Promise.all([
    fetchOpenMeteoJson(buildAtmosphereUrl(points, NL_ATMOSPHERE_MODEL), ATMOSPHERE_FETCH_TIMEOUT_MS, makeError),
    fetchOpenMeteoJson(buildAtmosphereUrl(points, EUROPE_ATMOSPHERE_MODEL), ATMOSPHERE_FETCH_TIMEOUT_MS, makeError),
  ]);
  return mapAtmospherePayload(nlPayload, europePayload, points, retrievedAt);
}

const cachedAtmosphere = unstable_cache(fetchAtmosphere, ["knmi-atmosphere", "v1"], {
  revalidate: ATMOSPHERE_CACHE_SECONDS,
});

/** Cached layers: at most one pair of upstream requests per hour for all users. */
export async function getAtmosphere(): Promise<AtmosphereResponse> {
  return cachedAtmosphere();
}

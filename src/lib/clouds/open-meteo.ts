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
  CLOUD_BANDS,
  CLOUD_HOURLY_FIELDS,
  CLOUDS_BOUNDS,
  CLOUDS_CACHE_SECONDS,
  CLOUDS_FETCH_TIMEOUT_MS,
  CLOUDS_FORECAST_HOURS,
  CLOUDS_MODEL,
  CLOUDS_STEP_LAT,
  CLOUDS_STEP_LON,
  type CloudBandId,
} from "./constants";
import type {
  CloudPoint,
  CloudPointSeries,
  CloudsErrorCode,
  CloudsResponse,
} from "./types";

export class CloudsUpstreamError extends UpstreamError<CloudsErrorCode> {
  constructor(code: CloudsErrorCode, httpStatus: number, message?: string) {
    super(code, httpStatus, message);
    this.name = "CloudsUpstreamError";
  }
}

const makeError = (code: CloudsErrorCode, status: number, message?: string) =>
  new CloudsUpstreamError(code, status, message);

type OpenMeteoHourly = Record<string, (number | null)[] | number[] | undefined>;
type OpenMeteoLocationPayload = { hourly?: OpenMeteoHourly };

export function buildCloudsGridCoordinates(): GridCoordinate[] {
  return buildModelGridCoordinates(CLOUDS_BOUNDS, CLOUDS_STEP_LAT, CLOUDS_STEP_LON);
}

export function buildCloudsUrl(points: GridCoordinate[]): string {
  return buildOpenMeteoRequestUrl({
    latitude: points.map((point) => point.latitude.toFixed(2)).join(","),
    longitude: points.map((point) => point.longitude.toFixed(2)).join(","),
    models: CLOUDS_MODEL,
    hourly: CLOUD_HOURLY_FIELDS,
    forecast_hours: String(CLOUDS_FORECAST_HOURS),
    timezone: "GMT",
    timeformat: "unixtime",
  });
}

function seriesForField(
  hourly: OpenMeteoHourly | undefined,
  field: string,
  hourCount: number,
): CloudPointSeries {
  const values = asNumberList(hourly?.[field]);
  return {
    coverPct: Array.from({ length: hourCount }, (_, hour) => {
      const value = values[hour];
      return value == null ? null : Math.round(value);
    }),
  };
}

export function mapCloudsPayload(
  payload: unknown,
  points: GridCoordinate[],
  retrievedAt: string,
): CloudsResponse {
  const rows = normalizeMultiLocationRows<OpenMeteoLocationPayload, CloudsUpstreamError>(
    payload,
    points.length,
    makeError,
  );
  const times = extractUnixIsoTimes(rows[0]?.hourly?.time as number[] | undefined, makeError);

  const mapped: CloudPoint[] = points.map((point, index) => {
    const hourly = rows[index]?.hourly;
    const bands = {} as Record<CloudBandId, CloudPointSeries>;
    for (const band of CLOUD_BANDS) {
      bands[band.id] = seriesForField(hourly, band.field, times.length);
    }
    return { id: point.id, latitude: point.latitude, longitude: point.longitude, bands };
  });

  return {
    times,
    bands: CLOUD_BANDS.map((band) => ({
      id: band.id,
      heightM: band.heightM,
      shortLabel: band.shortLabel,
      longLabel: band.longLabel,
    })),
    points: mapped,
    source: { provider: "open-meteo", model: CLOUDS_MODEL, retrievedAt },
  };
}

async function fetchClouds(): Promise<CloudsResponse> {
  const points = buildCloudsGridCoordinates();
  const retrievedAt = new Date().toISOString();
  const payload = await fetchOpenMeteoJson(
    buildCloudsUrl(points),
    CLOUDS_FETCH_TIMEOUT_MS,
    makeError,
  );
  return mapCloudsPayload(payload, points, retrievedAt);
}

export const getClouds = unstable_cache(fetchClouds, ["knmi-clouds", "v1"], {
  revalidate: CLOUDS_CACHE_SECONDS,
});

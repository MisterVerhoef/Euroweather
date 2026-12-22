import { NextResponse } from "next/server";

import {
  RADAR_FRAME_CACHE_SECONDS,
  RADAR_FRAME_HEIGHT,
  RADAR_FRAME_WIDTH,
  RADAR_MAX_HEIGHT,
  RADAR_MAX_WIDTH,
} from "@/lib/radar/constants";
import { RadarUpstreamError, type RadarErrorCode } from "@/lib/radar/errors";
import type { createFrameMemoryCache } from "@/lib/radar/frame-memory-cache";
import type { RadarValidationResult } from "@/lib/radar/validation";

const FRAME_CACHE_CONTROL = `public, max-age=${RADAR_FRAME_CACHE_SECONDS}, s-maxage=${RADAR_FRAME_CACHE_SECONDS}, immutable`;

type FrameMemoryCache = ReturnType<typeof createFrameMemoryCache>;

function radarErrorJson(code: RadarErrorCode, message: string, status: number): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status });
}

/** Parse and range-check radar PNG width/height query params. */
export function parseRadarDimensions(
  searchParams: URLSearchParams,
): RadarValidationResult<{ width: number; height: number }> {
  const widthRaw = searchParams.get("width");
  const heightRaw = searchParams.get("height");
  const width = widthRaw === null ? RADAR_FRAME_WIDTH : Number(widthRaw);
  const height = heightRaw === null ? RADAR_FRAME_HEIGHT : Number(heightRaw);

  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 64 ||
    height < 64 ||
    width > RADAR_MAX_WIDTH ||
    height > RADAR_MAX_HEIGHT
  ) {
    return {
      ok: false,
      code: "invalid_params",
      message: "Image width and height must be between 64 and 1024.",
    };
  }
  return { ok: true, value: { width, height } };
}

/** Shared GET handler for `/api/radar/times` and `/api/radar/forecast/times`. */
export function createRadarTimesHandler<T>(options: {
  getTimes: () => Promise<T>;
  cacheSeconds: number;
  resourceLabel: string;
}): () => Promise<NextResponse> {
  const { getTimes, cacheSeconds, resourceLabel } = options;
  return async function GET(): Promise<NextResponse> {
    try {
      const payload = await getTimes();
      return NextResponse.json(payload, {
        headers: {
          "Cache-Control": `public, max-age=30, s-maxage=${cacheSeconds}, must-revalidate`,
        },
      });
    } catch (error) {
      if (error instanceof RadarUpstreamError) {
        const message =
          error.code === "rate_limited"
            ? "KNMI WMS rate limit exceeded."
            : error.code === "missing_key"
              ? "KNMI WMS requires an API key for this request."
              : `Unable to retrieve ${resourceLabel} from KNMI WMS.`;
        return radarErrorJson(error.code, message, error.httpStatus);
      }
      return radarErrorJson(
        "upstream_error",
        `Unable to retrieve ${resourceLabel} from KNMI WMS.`,
        503,
      );
    }
  };
}

/** Shared frame cache + WMS fetch + stale-on-429 response handler for radar frame routes. */
export async function handleRadarFrameRequest(options: {
  cache: FrameMemoryCache;
  cacheKey: string;
  headers: Record<string, string>;
  fetchFrame: () => Promise<{ body: ArrayBuffer; contentType: string }>;
  resourceLabel: string;
}): Promise<NextResponse> {
  const { cache, cacheKey, headers, fetchFrame, resourceLabel } = options;

  const memoryHit = cache.read(cacheKey);
  if (memoryHit) {
    return new NextResponse(memoryHit.body, {
      status: 200,
      headers: {
        "Content-Type": memoryHit.contentType,
        "Cache-Control": FRAME_CACHE_CONTROL,
        ...headers,
        "X-Radar-Cache-Key": cacheKey,
      },
    });
  }

  try {
    const { body, contentType } = await fetchFrame();
    cache.store(cacheKey, body, contentType);
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": FRAME_CACHE_CONTROL,
        ...headers,
        "X-Radar-Cache-Key": cacheKey,
      },
    });
  } catch (error) {
    if (error instanceof RadarUpstreamError) {
      const stale = cache.readLastGood(cacheKey);
      if (error.code === "rate_limited" && stale) {
        return new NextResponse(stale.body, {
          status: 200,
          headers: {
            "Content-Type": stale.contentType,
            "Cache-Control": "public, max-age=60",
            ...headers,
            "X-Radar-Cache-Key": cacheKey,
            "X-Radar-Stale": "rate_limited",
          },
        });
      }
      return radarErrorJson(
        error.code,
        error.code === "rate_limited"
          ? "KNMI WMS rate limit exceeded."
          : `Unable to retrieve ${resourceLabel} from KNMI WMS.`,
        error.httpStatus,
      );
    }
    return radarErrorJson(
      "upstream_error",
      `Unable to retrieve ${resourceLabel} from KNMI WMS.`,
      503,
    );
  }
}

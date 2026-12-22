import { NextResponse } from "next/server";

import { FORECAST_LAYER, RADAR_STYLE } from "@/lib/radar/constants";
import { forecastCacheKey, isValidForecastRequest } from "@/lib/radar/forecast";
import { forecastFrameCache } from "@/lib/radar/frame-memory-cache";
import { handleRadarFrameRequest, parseRadarDimensions } from "@/lib/radar/route-helpers";
import { fetchForecastFramePng } from "@/lib/radar/wms";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const reference = searchParams.get("reference")?.trim() ?? "";
  const time = searchParams.get("time")?.trim() ?? "";

  if (!isValidForecastRequest(reference, time)) {
    return NextResponse.json(
      {
        error: {
          code: "invalid_params",
          message:
            "Parameters reference and time must be valid 5-minute ISO8601 instants (UTC) with time within +0 to +120 minutes of reference.",
        },
      },
      { status: 400 },
    );
  }

  const dims = parseRadarDimensions(searchParams);
  if (!dims.ok) {
    return NextResponse.json(
      { error: { code: dims.code, message: dims.message } },
      { status: 400 },
    );
  }

  const { width, height } = dims.value;
  return handleRadarFrameRequest({
    cache: forecastFrameCache,
    cacheKey: forecastCacheKey(reference, time),
    headers: { "X-Radar-Time": time, "X-Radar-Reference": reference },
    fetchFrame: () =>
      fetchForecastFramePng({
        reference,
        time,
        width,
        height,
        layer: FORECAST_LAYER,
        style: RADAR_STYLE,
      }),
    resourceLabel: "radar forecast frame",
  });
}

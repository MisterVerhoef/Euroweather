import { NextResponse } from "next/server";

import { observationFrameCache } from "@/lib/radar/frame-memory-cache";
import { handleRadarFrameRequest } from "@/lib/radar/route-helpers";
import { parseRadarFrameQuery, radarFrameCacheKey } from "@/lib/radar/validation";
import { fetchRadarFramePng, isTimeInRecentRadarWindow } from "@/lib/radar/wms";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const parsed = parseRadarFrameQuery(searchParams);

  if (!parsed.ok) {
    return NextResponse.json(
      { error: { code: parsed.code, message: parsed.message } },
      { status: 400 },
    );
  }

  const { time, width, height, layer, style } = parsed.value;

  if (!(await isTimeInRecentRadarWindow(time))) {
    return NextResponse.json(
      {
        error: {
          code: "invalid_params",
          message: "Requested time is outside the available radar window.",
        },
      },
      { status: 400 },
    );
  }

  return handleRadarFrameRequest({
    cache: observationFrameCache,
    cacheKey: radarFrameCacheKey(time),
    headers: { "X-Radar-Time": time },
    fetchFrame: () => fetchRadarFramePng({ time, width, height, layer, style }),
    resourceLabel: "radar frame",
  });
}
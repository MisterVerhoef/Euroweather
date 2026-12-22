import { RADAR_TIMES_CACHE_SECONDS } from "@/lib/radar/constants";
import { createRadarTimesHandler } from "@/lib/radar/route-helpers";
import { getRadarTimes } from "@/lib/radar/wms";

export const dynamic = "force-dynamic";

export const GET = createRadarTimesHandler({
  getTimes: getRadarTimes,
  cacheSeconds: RADAR_TIMES_CACHE_SECONDS,
  resourceLabel: "radar timestamps",
});
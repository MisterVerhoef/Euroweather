import { FORECAST_TIMES_CACHE_SECONDS } from "@/lib/radar/constants";
import { createRadarTimesHandler } from "@/lib/radar/route-helpers";
import { getForecastTimes } from "@/lib/radar/wms";

export const dynamic = "force-dynamic";

export const GET = createRadarTimesHandler({
  getTimes: getForecastTimes,
  cacheSeconds: FORECAST_TIMES_CACHE_SECONDS,
  resourceLabel: "radar forecast timestamps",
});

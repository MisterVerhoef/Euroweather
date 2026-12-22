import { createCachedOpenMeteoHandler } from "@/lib/http/open-meteo-client";
import { MODEL_GRID_CACHE_SECONDS } from "@/lib/model-grid/constants";
import { getModelGrid } from "@/lib/model-grid/open-meteo";

export const dynamic = "force-dynamic";

export const GET = createCachedOpenMeteoHandler({
  getData: getModelGrid,
  cacheSeconds: MODEL_GRID_CACHE_SECONDS,
  unavailableMessage: "Unable to retrieve the model grid from Open-Meteo.",
});

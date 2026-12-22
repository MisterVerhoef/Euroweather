import { ATMOSPHERE_CACHE_SECONDS } from "@/lib/atmosphere/constants";
import { getAtmosphere } from "@/lib/atmosphere/open-meteo";
import { createCachedOpenMeteoHandler } from "@/lib/http/open-meteo-client";

export const dynamic = "force-dynamic";

export const GET = createCachedOpenMeteoHandler({
  getData: getAtmosphere,
  cacheSeconds: ATMOSPHERE_CACHE_SECONDS,
  unavailableMessage: "Unable to retrieve atmosphere layers from Open-Meteo.",
});

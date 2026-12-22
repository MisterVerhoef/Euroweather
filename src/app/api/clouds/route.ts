import { CLOUDS_CACHE_SECONDS } from "@/lib/clouds/constants";
import { getClouds } from "@/lib/clouds/open-meteo";
import { createCachedOpenMeteoHandler } from "@/lib/http/open-meteo-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createCachedOpenMeteoHandler({
  getData: getClouds,
  cacheSeconds: CLOUDS_CACHE_SECONDS,
  rateLimitedMessage: "Het wolkenmodel is tijdelijk beperkt.",
  unavailableMessage: "Bewolking is tijdelijk niet beschikbaar.",
});

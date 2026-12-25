import { NextResponse } from "next/server";

import { LocationUpstreamError } from "@/lib/locations/errors";
import {
  decodeEuLocationId,
  EU_LOCATION_ID_PREFIX,
  getEuropeanLocationSuggestions,
} from "@/lib/locations/open-meteo-geocoding";
import { getLocationSuggestions, lookupLocation } from "@/lib/locations/pdok";
import type { LocationErrorBody } from "@/lib/locations/types";
import { parseLocationQueryParams } from "@/lib/locations/validation";
import { parseRegionParam } from "@/lib/region/constants";

export const dynamic = "force-dynamic";

const SUGGEST_CACHE_CONTROL =
  "public, max-age=300, s-maxage=300, stale-while-revalidate=60";
const LOOKUP_CACHE_CONTROL =
  "public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600";

function jsonError(
  code: LocationErrorBody["error"]["code"],
  message: string,
  status: number,
): NextResponse<LocationErrorBody> {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const region = parseRegionParam(searchParams.get("region"));
  const parsed = parseLocationQueryParams(
    searchParams.get("q"),
    searchParams.get("id"),
  );

  if (parsed.mode === "error") {
    return jsonError(parsed.code, parsed.message, 400);
  }

  try {
    if (parsed.mode === "suggest") {
      const results =
        region === "eu"
          ? await getEuropeanLocationSuggestions(parsed.q)
          : await getLocationSuggestions(parsed.q);
      return NextResponse.json(
        { results },
        { headers: { "Cache-Control": SUGGEST_CACHE_CONTROL } },
      );
    }

    if (parsed.id.startsWith(EU_LOCATION_ID_PREFIX)) {
      const decoded = decodeEuLocationId(parsed.id);
      if (!decoded) {
        return jsonError("not_found", "Locatie niet gevonden.", 404);
      }
      return NextResponse.json(
        { location: decoded },
        { headers: { "Cache-Control": LOOKUP_CACHE_CONTROL } },
      );
    }

    const location = await lookupLocation(parsed.id);
    return NextResponse.json(
      { location },
      { headers: { "Cache-Control": LOOKUP_CACHE_CONTROL } },
    );
  } catch (error) {
    if (error instanceof LocationUpstreamError) {
      const message =
        error.code === "not_found"
          ? "Locatie niet gevonden."
          : region === "eu"
            ? "Kan Europese locatieservice niet bereiken."
            : "Kan PDOK Locatieserver niet bereiken.";
      return jsonError(error.code, message, error.httpStatus);
    }

    return jsonError(
      "upstream_error",
      region === "eu"
        ? "Kan Europese locatieservice niet bereiken."
        : "Kan PDOK Locatieserver niet bereiken.",
      503,
    );
  }
}
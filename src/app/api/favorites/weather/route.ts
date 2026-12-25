import { NextResponse } from "next/server";

import {
  getFavoritesWeather,
  parseFavoriteCoordsParam,
} from "@/lib/location/favorites-weather";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const parsed = parseFavoriteCoordsParam(searchParams.get("coords"));

  if (!parsed.ok) {
    return NextResponse.json(
      { error: { code: "invalid_params", message: parsed.message } },
      { status: 400 },
    );
  }

  try {
    const data = await getFavoritesWeather(parsed.coords);
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=1200",
      },
    });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "upstream_error",
          message: "Kan actueel weer voor favorieten niet laden.",
        },
      },
      { status: 503 },
    );
  }
}

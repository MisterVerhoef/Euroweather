import { NextResponse } from "next/server";

import { getEuCitiesWeather } from "@/lib/region/eu-cities";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    const data = await getEuCitiesWeather();
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=1200",
      },
    });
  } catch {
    return NextResponse.json(
      { error: { code: "upstream_error", message: "Kan Europese steden niet laden." } },
      { status: 503 },
    );
  }
}

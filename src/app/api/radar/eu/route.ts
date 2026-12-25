import { NextResponse } from "next/server";

import { getEuRadarTimes } from "@/lib/radar/rainviewer";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const data = await getEuRadarTimes();
  if (!data) {
    return NextResponse.json(
      { error: { code: "upstream_error", message: "Europese radar tijdelijk niet beschikbaar." } },
      { status: 503 },
    );
  }
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "public, max-age=60, s-maxage=120, stale-while-revalidate=300",
    },
  });
}

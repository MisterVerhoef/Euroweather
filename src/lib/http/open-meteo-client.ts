import { upstreamFetch } from "@/lib/http/upstream-fetch";
import { OPEN_METEO_PUBLIC_BASE } from "@/lib/weather/constants";

export type OpenMeteoErrorFactory<E extends Error> = (
  code: "rate_limited" | "upstream_error",
  httpStatus: number,
  message?: string,
) => E;

/** Build a public Open-Meteo URL (no API key required for non-commercial use). */
export function buildOpenMeteoRequestUrl(
  params: Record<string, string>,
  baseUrl: string = OPEN_METEO_PUBLIC_BASE,
): string {
  const search = new URLSearchParams(params);
  return `${baseUrl}?${search.toString()}`;
}

/** Fetch JSON from Open-Meteo with timeout, rate-limit, and HTTP status mapping. */
export async function fetchOpenMeteoJson<T, E extends Error>(
  url: string,
  timeoutMs: number,
  createError: OpenMeteoErrorFactory<E>,
  label = "Open-Meteo",
): Promise<T> {
  let response: Response;
  try {
    response = await upstreamFetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    throw createError(
      "upstream_error",
      503,
      isTimeout ? `${label} request timed out` : `${label} request failed`,
    );
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw createError("rate_limited", 429);
    }
    throw createError("upstream_error", response.status >= 500 ? 503 : 502);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw createError("upstream_error", 502);
  }
}

/** Normalize an Open-Meteo multi-location response (array or single object) and verify length. */
export function normalizeMultiLocationRows<T, E extends Error>(
  payload: unknown,
  expectedCount: number,
  createError: OpenMeteoErrorFactory<E>,
  locationLabel = "locations",
): T[] {
  const rows: T[] = Array.isArray(payload)
    ? (payload as T[])
    : payload && typeof payload === "object"
      ? [payload as T]
      : [];
  if (rows.length !== expectedCount) {
    throw createError(
      "upstream_error",
      502,
      `Expected ${expectedCount} ${locationLabel}, got ${rows.length}`,
    );
  }
  return rows;
}

/** Convert an Open-Meteo unixtime array to ISO-8601 strings, throwing if empty. */
export function extractUnixIsoTimes<E extends Error>(
  unixTimes: number[] | undefined,
  createError: OpenMeteoErrorFactory<E>,
): string[] {
  if (!unixTimes || unixTimes.length === 0) {
    throw createError("upstream_error", 502, "No hourly times");
  }
  return unixTimes.map((seconds) => new Date(seconds * 1000).toISOString());
}

/** Coerce an unknown hourly field array into finite numbers or nulls. */
export function asNumberList(value: unknown): (number | null)[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) =>
    typeof item === "number" && Number.isFinite(item) ? item : null,
  );
}

/** Shared GET handler factory for cached, parameterless Open-Meteo grid routes. */
export function createCachedOpenMeteoHandler<T>(options: {
  getData: () => Promise<T>;
  cacheSeconds: number;
  rateLimitedMessage?: string;
  unavailableMessage: string;
}): () => Promise<Response> {
  const {
    getData,
    cacheSeconds,
    rateLimitedMessage = "Open-Meteo rate limit exceeded.",
    unavailableMessage,
  } = options;
  const cacheControl = `public, max-age=300, s-maxage=${cacheSeconds / 2}, stale-while-revalidate=600`;

  return async function GET(): Promise<Response> {
    const { NextResponse } = await import("next/server");
    const { UpstreamError } = await import("@/lib/http/upstream-error");
    try {
      const data = await getData();
      return NextResponse.json(data, { headers: { "Cache-Control": cacheControl } });
    } catch (error) {
      const code =
        error instanceof UpstreamError && error.code === "rate_limited"
          ? "rate_limited"
          : "upstream_error";
      const status =
        error instanceof UpstreamError
          ? error.httpStatus === 429
            ? 429
            : error.httpStatus >= 500
              ? 503
              : 502
          : 503;
      const message = code === "rate_limited" ? rateLimitedMessage : unavailableMessage;
      return NextResponse.json({ error: { code, message } }, { status });
    }
  };
}

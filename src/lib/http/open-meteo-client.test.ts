import { describe, expect, it } from "vitest";

import {
  asNumberList,
  buildOpenMeteoRequestUrl,
  createCachedOpenMeteoHandler,
  extractUnixIsoTimes,
  normalizeMultiLocationRows,
} from "./open-meteo-client";
import { UpstreamError } from "./upstream-error";

class TestUpstreamError extends UpstreamError<"rate_limited" | "upstream_error"> {}

const makeError = (
  code: "rate_limited" | "upstream_error",
  httpStatus: number,
  message?: string,
) => new TestUpstreamError(code, httpStatus, message);

describe("open-meteo-client", () => {
  it("always builds public Open-Meteo URLs without an API key", () => {
    const forecastUrl = buildOpenMeteoRequestUrl({ latitude: "52.1", longitude: "5.2" });
    expect(forecastUrl).toContain("https://api.open-meteo.com/v1/forecast?");
    expect(forecastUrl).not.toContain("apikey=");

    const customUrl = buildOpenMeteoRequestUrl(
      { latitude: "52.1", longitude: "5.2" },
      "https://ensemble-api.open-meteo.com/v1/ensemble",
    );
    expect(customUrl).toContain("https://ensemble-api.open-meteo.com/v1/ensemble?");
    expect(customUrl).not.toContain("apikey=");
  });

  it("normalizes single object or array multi-location responses", () => {
    expect(normalizeMultiLocationRows({ id: 1 }, 1, makeError)).toEqual([{ id: 1 }]);
    expect(normalizeMultiLocationRows([{ id: 1 }, { id: 2 }], 2, makeError)).toHaveLength(2);
    expect(() => normalizeMultiLocationRows([{ id: 1 }], 2, makeError)).toThrow(TestUpstreamError);
  });

  it("converts unix seconds to ISO timestamps and rejects empty lists", () => {
    expect(extractUnixIsoTimes([0, 3600], makeError)).toEqual([
      "1970-01-01T00:00:00.000Z",
      "1970-01-01T01:00:00.000Z",
    ]);
    expect(() => extractUnixIsoTimes([], makeError)).toThrow(TestUpstreamError);
  });

  it("coerces hourly arrays into finite numbers or nulls", () => {
    expect(asNumberList([12.5, null, Number.NaN, "x", Number.POSITIVE_INFINITY, 0])).toEqual([
      12.5,
      null,
      null,
      null,
      null,
      0,
    ]);
    expect(asNumberList("not-an-array")).toEqual([]);
  });

  it("maps UpstreamError statuses cleanly in createCachedOpenMeteoHandler", async () => {
    const okHandler = createCachedOpenMeteoHandler({
      getData: async () => ({ ok: true }),
      cacheSeconds: 3600,
      unavailableMessage: "Niet beschikbaar",
    });
    const okRes = await okHandler();
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("cache-control")).toContain("s-maxage=1800");
    expect(await okRes.json()).toEqual({ ok: true });

    const limitedHandler = createCachedOpenMeteoHandler({
      getData: async () => {
        throw makeError("rate_limited", 429);
      },
      cacheSeconds: 3600,
      unavailableMessage: "Niet beschikbaar",
    });
    const limitedRes = await limitedHandler();
    expect(limitedRes.status).toBe(429);
    expect(await limitedRes.json()).toEqual({
      error: { code: "rate_limited", message: "Open-Meteo rate limit exceeded." },
    });

    const failHandler = createCachedOpenMeteoHandler({
      getData: async () => {
        throw makeError("upstream_error", 503);
      },
      cacheSeconds: 3600,
      unavailableMessage: "Niet beschikbaar",
    });
    const failRes = await failHandler();
    expect(failRes.status).toBe(503);
    expect(await failRes.json()).toEqual({
      error: { code: "upstream_error", message: "Niet beschikbaar" },
    });
  });
});

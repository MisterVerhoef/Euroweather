import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildUvIndexUrl,
  classifyUvIndex,
  clearUvIndexCacheForTests,
  getUvIndexSafe,
  mapUvPayload,
  uvMarkerPercent,
  type OpenMeteoUvPayload,
} from "./uv";

describe("classifyUvIndex", () => {
  it("classifies WHO / KNMI Zonkracht thresholds accurately", () => {
    expect(classifyUvIndex(0).level).toBe("low");
    expect(classifyUvIndex(0).label).toBe("Laag");
    expect(classifyUvIndex(2.9).level).toBe("low");

    expect(classifyUvIndex(3).level).toBe("moderate");
    expect(classifyUvIndex(3).label).toBe("Matig");
    expect(classifyUvIndex(5.9).level).toBe("moderate");

    expect(classifyUvIndex(6).level).toBe("high");
    expect(classifyUvIndex(6).label).toBe("Hoog");
    expect(classifyUvIndex(7.9).level).toBe("high");

    expect(classifyUvIndex(8).level).toBe("very-high");
    expect(classifyUvIndex(8).label).toBe("Zeer hoog");
    expect(classifyUvIndex(10.9).level).toBe("very-high");

    expect(classifyUvIndex(11).level).toBe("extreme");
    expect(classifyUvIndex(11).label).toBe("Extreem");
    expect(classifyUvIndex(14).level).toBe("extreme");
  });

  it("handles negative or non-finite values safely as low", () => {
    expect(classifyUvIndex(-2).level).toBe("low");
    expect(classifyUvIndex(Number.NaN).level).toBe("low");
  });
});

describe("uvMarkerPercent", () => {
  it("maps 0..11 linearly and clamps out-of-range inputs", () => {
    expect(uvMarkerPercent(-1)).toBe(0);
    expect(uvMarkerPercent(0)).toBe(0);
    expect(uvMarkerPercent(5.5)).toBe(50);
    expect(uvMarkerPercent(11)).toBe(100);
    expect(uvMarkerPercent(14.5)).toBe(100);
    expect(uvMarkerPercent(Number.NaN)).toBe(0);
  });
});

describe("buildUvIndexUrl", () => {
  it("targets the keyless Open-Meteo Air Quality CAMS endpoint with Amsterdam timezone", () => {
    const url = buildUvIndexUrl(52.3702, 4.8952);
    expect(url).toContain("https://air-quality-api.open-meteo.com/v1/air-quality?");
    expect(url).toContain("latitude=52.3702");
    expect(url).toContain("longitude=4.8952");
    expect(url).toContain("current=uv_index%2Cuv_index_clear_sky");
    expect(url).toContain("hourly=uv_index");
    expect(url).toContain("forecast_days=1");
    expect(url).toContain("timezone=Europe%2FAmsterdam");
  });
});

describe("mapUvPayload", () => {
  it("extracts current, clear-sky, and today's peak UV and peak clock time", () => {
    const payload: OpenMeteoUvPayload = {
      current: {
        time: "2026-07-12T10:00",
        uv_index: 4.2,
        uv_index_clear_sky: 5.4,
      },
      hourly: {
        time: [
          "2026-07-12T09:00",
          "2026-07-12T12:00",
          "2026-07-12T13:00",
          "2026-07-12T14:00",
          "2026-07-13T13:00",
        ],
        uv_index: [2.8, 6.9, 7.6, 7.1, 9.9],
      },
    };

    expect(mapUvPayload(payload)).toEqual({
      current: 4.2,
      clearSky: 5.4,
      maxToday: 7.6,
      maxTime: "13:00",
      time: "2026-07-12T10:00",
    });
  });

  it("sets maxTime to null when peak UV today is negligible (polar/winter zero)", () => {
    const payload: OpenMeteoUvPayload = {
      current: {
        time: "2026-12-23T15:00",
        uv_index: 0,
        uv_index_clear_sky: 0,
      },
      hourly: {
        time: ["2026-12-23T12:00", "2026-12-23T13:00"],
        uv_index: [0, 0.02],
      },
    };

    expect(mapUvPayload(payload)).toEqual({
      current: 0,
      clearSky: 0,
      maxToday: 0.02,
      maxTime: null,
      time: "2026-12-23T15:00",
    });
  });

  it("returns null when current uv_index is absent or null", () => {
    expect(mapUvPayload({})).toBeNull();
    expect(mapUvPayload({ current: { time: "2026-07-12T10:00", uv_index: null } })).toBeNull();
  });
});

describe("getUvIndexSafe", () => {
  beforeEach(() => {
    clearUvIndexCacheForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns normalized UV data and caches repeat calls for the same grid cell", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          current: {
            time: "2026-06-21T11:00",
            uv_index: 5.1,
            uv_index_clear_sky: 6.0,
          },
          hourly: {
            time: ["2026-06-21T13:00"],
            uv_index: [7.2],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const first = await getUvIndexSafe(52.3702, 4.8952);
    const second = await getUvIndexSafe(52.3711, 4.8954);

    expect(first).toEqual({
      current: 5.1,
      clearSky: 6.0,
      maxToday: 7.2,
      maxTime: "13:00",
      time: "2026-06-21T11:00",
    });
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns null instead of throwing when the upstream fails", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network down"));

    await expect(getUvIndexSafe(40.4168, -3.7038)).resolves.toBeNull();
  });
});

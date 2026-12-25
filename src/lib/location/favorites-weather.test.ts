import { describe, expect, it } from "vitest";

import {
  buildFavoritesOpenMeteoUrl,
  favoriteWeatherKey,
  mapFavoritesOpenMeteoPayload,
  parseFavoriteCoordsParam,
  serializeFavoriteCoordsParam,
} from "./favorites-weather";

describe("favorites-weather helpers", () => {
  it("quantizes, deduplicates, and sorts coordinate keys for stable CDN caching", () => {
    const param = serializeFavoriteCoordsParam([
      { latitude: 52.3702, longitude: 4.8952 },
      { latitude: 51.9244, longitude: 4.4777 },
      { latitude: 52.3711, longitude: 4.8961 },
    ]);
    expect(param).toBe("51.92,4.48;52.37,4.90");
  });

  it("parses valid coordinate pairs and rejects malformed or oversized batches", () => {
    const ok = parseFavoriteCoordsParam("52.37,4.90;51.92,4.48");
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.coords).toHaveLength(2);
      expect(ok.coords[0]?.key).toBe("52.37,4.90");
    }

    expect(parseFavoriteCoordsParam(null).ok).toBe(false);
    expect(parseFavoriteCoordsParam("not-a-coord").ok).toBe(false);
    expect(parseFavoriteCoordsParam("99,4.90").ok).toBe(false);

    const tooMany = Array.from({ length: 13 }, (_, i) => `${50 + i * 0.1},4.5`).join(";");
    expect(parseFavoriteCoordsParam(tooMany).ok).toBe(false);
  });

  it("builds a single batched Open-Meteo URL and maps single or array payloads", () => {
    const coords = [
      { key: favoriteWeatherKey(52.37, 4.9), latitude: 52.37, longitude: 4.9 },
      { key: favoriteWeatherKey(51.92, 4.48), latitude: 51.92, longitude: 4.48 },
    ];
    const url = new URL(buildFavoritesOpenMeteoUrl(coords));
    expect(url.searchParams.get("latitude")).toBe("52.37,51.92");
    expect(url.searchParams.get("longitude")).toBe("4.90,4.48");
    expect(url.searchParams.get("current")).toContain("apparent_temperature");

    const mapped = mapFavoritesOpenMeteoPayload(coords, [
      {
        current: {
          temperature_2m: 11.2,
          apparent_temperature: 8.6,
          weather_code: 3,
          is_day: 1,
        },
      },
      {
        current: {
          temperature_2m: 9.8,
          weather_code: 61,
          is_day: 0,
        },
      },
    ]);

    expect(mapped).toEqual([
      {
        key: "52.37,4.90",
        temperature2m: 11.2,
        apparentTemperature: 8.6,
        weatherCode: 3,
        isDay: true,
      },
      {
        key: "51.92,4.48",
        temperature2m: 9.8,
        weatherCode: 61,
        isDay: false,
      },
    ]);
  });
});

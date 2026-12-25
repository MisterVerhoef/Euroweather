import { describe, expect, it } from "vitest";

import { MODEL_DOMAIN } from "./constants";
import { parseWeatherQueryParams, roundCoordinate } from "./validation";

describe("parseWeatherQueryParams", () => {
  it("rejects missing parameters", () => {
    expect(parseWeatherQueryParams(null, "5")).toMatchObject({
      ok: false,
      code: "invalid_params",
    });
    expect(parseWeatherQueryParams("52", null)).toMatchObject({
      ok: false,
      code: "invalid_params",
    });
  });

  it("rejects non-numeric values", () => {
    expect(parseWeatherQueryParams("abc", "5")).toMatchObject({
      ok: false,
      code: "invalid_params",
    });
    expect(parseWeatherQueryParams("52", "NaN")).toMatchObject({
      ok: false,
      code: "invalid_params",
    });
  });

  it("rejects coordinates outside the model domain", () => {
    expect(
      parseWeatherQueryParams(
        String(MODEL_DOMAIN.latMin - 0.1),
        String(MODEL_DOMAIN.lonMin + 5),
      ),
    ).toMatchObject({ ok: false, code: "out_of_domain" });

    expect(
      parseWeatherQueryParams(
        String(MODEL_DOMAIN.latMax + 0.1),
        String(MODEL_DOMAIN.lonMin + 5),
      ),
    ).toMatchObject({ ok: false, code: "out_of_domain" });

    expect(
      parseWeatherQueryParams(
        String(MODEL_DOMAIN.latMin + 2),
        String(MODEL_DOMAIN.lonMax + 0.1),
      ),
    ).toMatchObject({ ok: false, code: "out_of_domain" });
  });

  it("accepts coordinates inside the domain", () => {
    const result = parseWeatherQueryParams("52.37", "4.89");
    expect(result).toEqual({ ok: true, lat: 52.37, lon: 4.89 });
  });

  it("accepts Malta, Crete, and the Canary Islands in Europa mode", () => {
    expect(parseWeatherQueryParams("35.9", "14.51", "eu")).toEqual({
      ok: true,
      lat: 35.9,
      lon: 14.51,
    });
    expect(parseWeatherQueryParams("35.34", "25.14", "eu")).toEqual({
      ok: true,
      lat: 35.34,
      lon: 25.14,
    });
    expect(parseWeatherQueryParams("28.46", "-16.25", "eu")).toEqual({
      ok: true,
      lat: 28.46,
      lon: -16.25,
    });
    expect(parseWeatherQueryParams("27.74", "-18.0", "eu")).toEqual({
      ok: true,
      lat: 27.74,
      lon: -18,
    });
  });
});

describe("roundCoordinate", () => {
  it("rounds to two decimal places", () => {
    expect(roundCoordinate(52.376543)).toBe(52.38);
    expect(roundCoordinate(4.89123)).toBe(4.89);
  });
});
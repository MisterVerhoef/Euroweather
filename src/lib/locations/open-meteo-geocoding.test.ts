import { describe, expect, it } from "vitest";

import { decodeEuLocationId, encodeEuLocationId } from "./open-meteo-geocoding";

describe("European location id codec", () => {
  it("round-trips a European city with diacritics", () => {
    const id = encodeEuLocationId("Zürich", 47.3769, 8.5417, "ch");
    const decoded = decodeEuLocationId(id);
    expect(decoded).toEqual({
      id,
      name: "Zürich",
      label: "Zürich, CH",
      latitude: 47.3769,
      longitude: 8.5417,
    });
  });

  it("rejects non-eu ids and out-of-domain coordinates", () => {
    expect(decodeEuLocationId("wpl-1234")).toBeNull();
    expect(decodeEuLocationId("eu:bad")).toBeNull();
    const nyc = encodeEuLocationId("New York", 40.7128, -74.006, "US");
    expect(decodeEuLocationId(nyc)).toBeNull();
  });
});

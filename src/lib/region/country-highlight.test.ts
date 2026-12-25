import { describe, expect, it } from "vitest";

import {
  buildCountryInverseMaskGeoJson,
  buildCountryOutlineGeoJson,
  findEuropeanCountryAt,
  ringSignedArea,
} from "./country-highlight";

describe("European country highlight lookup and mask geometry", () => {
  it("matches France for Paris, Lyon, Marseille, and Ajaccio (Corsica)", () => {
    expect(findEuropeanCountryAt(48.8566, 2.3522)?.code).toBe("FR");
    expect(findEuropeanCountryAt(45.764, 4.8357)?.code).toBe("FR");
    expect(findEuropeanCountryAt(43.2965, 5.3698)?.code).toBe("FR");
    expect(findEuropeanCountryAt(41.9192, 8.7386)?.code).toBe("FR");
  });

  it("matches other major European cities to their respective countries", () => {
    expect(findEuropeanCountryAt(52.3702, 4.8952)?.code).toBe("NL");
    expect(findEuropeanCountryAt(47.3769, 8.5417)?.code).toBe("CH");
    expect(findEuropeanCountryAt(52.52, 13.405)?.code).toBe("DE");
    expect(findEuropeanCountryAt(40.4168, -3.7038)?.code).toBe("ES");
    expect(findEuropeanCountryAt(41.9028, 12.4964)?.code).toBe("IT");
    expect(findEuropeanCountryAt(51.5074, -0.1278)?.code).toBe("GB");
  });

  it("matches Malta, Crete, and the Canary Islands to their countries", () => {
    expect(findEuropeanCountryAt(35.8989, 14.5146)?.code).toBe("MT");
    expect(findEuropeanCountryAt(35.3387, 25.1442)?.code).toBe("GR");
    expect(findEuropeanCountryAt(28.4636, -16.2518)?.code).toBe("ES");
    expect(findEuropeanCountryAt(28.1235, -15.4363)?.code).toBe("ES");
    expect(findEuropeanCountryAt(28.963, -13.5477)?.code).toBe("ES");
  });

  it("builds a valid inverse mask with counter-clockwise exterior and clockwise country holes", () => {
    const france = findEuropeanCountryAt(48.8566, 2.3522)!;
    const mask = buildCountryInverseMaskGeoJson(france);
    const rings = mask.features[0]!.geometry.coordinates;
    expect(rings.length).toBeGreaterThanOrEqual(2);
    // World outer ring is CCW (positive signed area)
    expect(ringSignedArea(rings[0]! as [number, number][])).toBeGreaterThan(0);
    // Every cut-out hole is CW (negative signed area)
    for (let i = 1; i < rings.length; i += 1) {
      expect(ringSignedArea(rings[i]! as [number, number][])).toBeLessThan(0);
    }

    const outline = buildCountryOutlineGeoJson(france);
    expect(outline.features[0]!.geometry.type).toBe("MultiPolygon");
    expect(outline.features[0]!.properties?.code).toBe("FR");
  });
});

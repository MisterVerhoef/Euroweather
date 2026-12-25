import { describe, expect, it } from "vitest";

import {
  bearingToSectorCode,
  beaufortToWindBand,
  buildWindRose,
  computeWindRoseRingMaxPct,
  describeWindSectorPath,
  extractWindSamples,
  polarToCartesian,
} from "./wind-rose";

describe("bearingToSectorCode", () => {
  it("maps cardinal, intercardinal, and wrapped angles to Dutch 8-point compass", () => {
    expect(bearingToSectorCode(0)).toBe("N");
    expect(bearingToSectorCode(350)).toBe("N");
    expect(bearingToSectorCode(45)).toBe("NO");
    expect(bearingToSectorCode(90)).toBe("O");
    expect(bearingToSectorCode(135)).toBe("ZO");
    expect(bearingToSectorCode(180)).toBe("Z");
    expect(bearingToSectorCode(225)).toBe("ZW");
    expect(bearingToSectorCode(270)).toBe("W");
    expect(bearingToSectorCode(315)).toBe("NW");
    expect(bearingToSectorCode(-45)).toBe("NW");
  });
});

describe("beaufortToWindBand", () => {
  it("groups Beaufort forces into 4 calibrated bands and null for calm", () => {
    expect(beaufortToWindBand(0)).toBeNull();
    expect(beaufortToWindBand(1)).toBe("zwak");
    expect(beaufortToWindBand(2)).toBe("zwak");
    expect(beaufortToWindBand(3)).toBe("matig");
    expect(beaufortToWindBand(4)).toBe("matig");
    expect(beaufortToWindBand(5)).toBe("krachtig");
    expect(beaufortToWindBand(6)).toBe("krachtig");
    expect(beaufortToWindBand(7)).toBe("hard");
    expect(beaufortToWindBand(10)).toBe("hard");
  });
});

describe("buildWindRose", () => {
  it("aggregates frequency, stacked Beaufort bands, dominant sector, and calm hours", () => {
    const rose = buildWindRose([
      { speedKmh: 24, directionDeg: 225, label: "12:00" }, // ZW, Bft 4 (matig)
      { speedKmh: 36, directionDeg: 230, label: "13:00" }, // ZW, Bft 5 (krachtig)
      { speedKmh: 58, directionDeg: 220, label: "14:00" }, // ZW, Bft 7 (hard)
      { speedKmh: 10, directionDeg: 275, label: "15:00" }, // W, Bft 2 (zwak)
      { speedKmh: 0.2, directionDeg: 90, label: "16:00" }, // Windstil (Bft 0)
    ]);

    expect(rose.totalCount).toBe(5);
    expect(rose.directedCount).toBe(4);
    expect(rose.calmCount).toBe(1);
    expect(rose.calmPct).toBe(20);
    expect(rose.dominantSector?.code).toBe("ZW");
    expect(rose.dominantSector?.count).toBe(3);
    expect(rose.dominantSector?.sharePct).toBe(60);
    expect(rose.dominantSector?.maxBeaufort).toBe(7);
    expect(rose.peakKmh).toBe(58);
    expect(rose.peakBeaufort).toBe(7);
    expect(rose.peakDirection).toBe("ZW");
    expect(rose.ringMaxPct).toBe(60);

    const zwBands = rose.dominantSector!.bands;
    expect(zwBands.map((b) => ({ key: b.key, count: b.count }))).toEqual([
      { key: "zwak", count: 0 },
      { key: "matig", count: 1 },
      { key: "krachtig", count: 1 },
      { key: "hard", count: 1 },
    ]);
    // Cumulative stacked percentage ends at total sector share (60%)
    expect(zwBands[zwBands.length - 1]!.endPct).toBeCloseTo(60, 5);
  });

  it("handles empty samples gracefully", () => {
    const rose = buildWindRose([]);
    expect(rose.totalCount).toBe(0);
    expect(rose.dominantSector).toBeNull();
    expect(rose.sectors).toHaveLength(8);
    expect(rose.ringMaxPct).toBe(40);
  });
});

describe("computeWindRoseRingMaxPct & polar geometry", () => {
  it("picks clean stepped scale caps", () => {
    expect(computeWindRoseRingMaxPct(0)).toBe(40);
    expect(computeWindRoseRingMaxPct(18)).toBe(20);
    expect(computeWindRoseRingMaxPct(34)).toBe(40);
    expect(computeWindRoseRingMaxPct(61)).toBe(80);
    expect(computeWindRoseRingMaxPct(95)).toBe(100);
  });

  it("maps 0 deg to top (North) and 90 deg to right (East)", () => {
    const north = polarToCartesian(100, 100, 50, 0);
    expect(north.x).toBeCloseTo(100, 5);
    expect(north.y).toBeCloseTo(50, 5);

    const east = polarToCartesian(100, 100, 50, 90);
    expect(east.x).toBeCloseTo(150, 5);
    expect(east.y).toBeCloseTo(100, 5);
  });

  it("produces valid annular SVG path commands and empty string for degenerate radii", () => {
    expect(describeWindSectorPath(100, 100, 20, 20, 0)).toBe("");
    const path = describeWindSectorPath(100, 100, 14, 60, 225, 18);
    expect(path.startsWith("M ")).toBe(true);
    expect(path).toContain(" A 60.00 60.00 ");
    expect(path).toContain(" A 14.00 14.00 ");
    expect(path.endsWith(" Z")).toBe(true);
  });
});

describe("extractWindSamples", () => {
  it("extracts daily samples when daily window is selected", () => {
    const samples = extractWindSamples(
      [],
      [
        {
          date: "2026-12-24",
          temperatureMin: 3,
          temperatureMax: 9,
          precipitationSum: 0,
          windSpeedMax: 28,
          windDirectionDominant: 240,
          weatherCode: 3,
        },
      ],
      "daily",
    );
    expect(samples).toHaveLength(1);
    expect(samples[0]!.speedKmh).toBe(28);
    expect(samples[0]!.directionDeg).toBe(240);
  });
});

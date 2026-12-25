import { describe, expect, it, vi } from "vitest";

import { RADAR_LAYER_ID, RADAR_SOURCE_ID } from "@/lib/radar/map-style";
import { HILLSHADE_LAYER_ID } from "@/lib/radar/terrain";

import {
  applyRadarFrameOverlay,
  removeRadarFrameOverlay,
  type RadarImageCoordinates,
} from "./radar-frame-overlay";

const COORDS: RadarImageCoordinates = [
  [0, 56],
  [10, 56],
  [10, 49],
  [0, 49],
];

describe("applyRadarFrameOverlay", () => {
  it("returns false without throwing when map style is null (disposed or uninitialized map)", () => {
    const map = {
      getStyle: () => undefined,
      isStyleLoaded: () => false,
      getSource: () => {
        throw new TypeError("Cannot read properties of null (reading 'getSource')");
      },
      addSource: vi.fn(),
      getLayer: vi.fn(),
      addLayer: vi.fn(),
      removeLayer: vi.fn(),
      removeSource: vi.fn(),
    };

    expect(applyRadarFrameOverlay(map as never, "blob:frame-1", COORDS)).toBe(false);
    expect(map.addSource).not.toHaveBeenCalled();
  });

  it("returns false cleanly if getSource throws a MapLibre null-style TypeError", () => {
    const map = {
      getStyle: () => ({ version: 8, sources: {}, layers: [] }),
      isStyleLoaded: () => true,
      getSource: () => {
        throw new TypeError("Cannot read properties of null (reading 'getSource')");
      },
      addSource: vi.fn(),
      getLayer: vi.fn(),
      addLayer: vi.fn(),
      removeLayer: vi.fn(),
      removeSource: vi.fn(),
    };

    expect(applyRadarFrameOverlay(map as never, "blob:frame-1", COORDS)).toBe(false);
  });

  it("updates an existing radar image source in place", () => {
    const updateImage = vi.fn();
    const map = {
      getStyle: () => ({ version: 8, sources: {}, layers: [] }),
      isStyleLoaded: () => true,
      getSource: (id: string) => (id === RADAR_SOURCE_ID ? { updateImage } : undefined),
      addSource: vi.fn(),
      getLayer: vi.fn(),
      addLayer: vi.fn(),
      removeLayer: vi.fn(),
      removeSource: vi.fn(),
    };

    expect(applyRadarFrameOverlay(map as never, "blob:frame-2", COORDS)).toBe(true);
    expect(updateImage).toHaveBeenCalledWith({ url: "blob:frame-2", coordinates: COORDS });
    expect(map.addSource).not.toHaveBeenCalled();
  });

  it("adds source and layer below hillshade when style is loaded and source is missing", () => {
    const onLayerAdded = vi.fn();
    const map = {
      getStyle: () => ({ version: 8, sources: {}, layers: [] }),
      isStyleLoaded: () => true,
      getSource: () => undefined,
      addSource: vi.fn(),
      getLayer: (id: string) => (id === HILLSHADE_LAYER_ID ? { id } : undefined),
      addLayer: vi.fn(),
      removeLayer: vi.fn(),
      removeSource: vi.fn(),
    };

    expect(applyRadarFrameOverlay(map as never, "blob:frame-3", COORDS, onLayerAdded)).toBe(true);
    expect(map.addSource).toHaveBeenCalledWith(RADAR_SOURCE_ID, {
      type: "image",
      url: "blob:frame-3",
      coordinates: COORDS,
    });
    expect(map.addLayer).toHaveBeenCalledWith(
      expect.objectContaining({ id: RADAR_LAYER_ID, source: RADAR_SOURCE_ID }),
      HILLSHADE_LAYER_ID,
    );
    expect(onLayerAdded).toHaveBeenCalledTimes(1);
  });
});

describe("removeRadarFrameOverlay", () => {
  it("does not throw when style is missing or disposed", () => {
    const map = {
      getStyle: () => undefined,
      isStyleLoaded: () => false,
      getSource: () => {
        throw new TypeError("Cannot read properties of null (reading 'getSource')");
      },
      addSource: vi.fn(),
      getLayer: () => {
        throw new TypeError("Cannot read properties of null (reading 'getLayer')");
      },
      addLayer: vi.fn(),
      removeLayer: vi.fn(),
      removeSource: vi.fn(),
    };

    expect(() => removeRadarFrameOverlay(map as never)).not.toThrow();
  });
});

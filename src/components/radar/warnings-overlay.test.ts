import type { Map as MaplibreMap } from "maplibre-gl";
import { describe, expect, it, vi } from "vitest";

import type { WarningView } from "@/lib/warnings/types";

import {
  bindWarningOverlaySync,
  syncWarningOverlay,
  WARNINGS_FILL_LAYER_ID,
  WARNINGS_LINE_LAYER_ID,
  WARNINGS_SOURCE_ID,
} from "./warnings-overlay";

function sampleWarning(): WarningView {
  return {
    id: "knmi-test-1",
    type: "warning",
    phenomenon: "wind",
    phenomenonNl: "Windstoten",
    onset: "2026-11-20T10:00:00Z",
    expires: "2026-11-20T16:00:00Z",
    issuedAt: "2026-11-20T09:00:00Z",
    headline: "Code geel voor windstoten",
    description: "Stevige windstoten aan de kust.",
    detailedDescription: null,
    impact: null,
    instruction: null,
    parts: [
      {
        id: "part-1",
        color: "yellow",
        severity: "Moderate",
        areaDescription: "Noord-Holland",
        onset: "2026-11-20T10:00:00Z",
        expires: "2026-11-20T16:00:00Z",
        probabilityRange: null,
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [4.5, 52.2],
              [5.1, 52.2],
              [5.1, 52.6],
              [4.5, 52.6],
              [4.5, 52.2],
            ],
          ],
        },
      },
    ],
  };
}

/**
 * Minimal MapLibre stub that synchronously emits `styledata` on every style
 * mutation (mirroring real MapLibre GL JS behaviour during setData, addSource,
 * addImage, removeLayer and addLayer).
 */
function createReEntrantMapStub(options?: { failFirstStyleCalls?: number }) {
  const listeners = new Map<string, Set<() => void>>();
  const sources = new Map<string, { setData: (data: unknown) => void }>();
  const layers = new Set<string>();
  const images = new Set<string>();
  let remainingStyleErrors = options?.failFirstStyleCalls ?? 0;

  const emit = (event: string) => {
    const handlers = listeners.get(event);
    if (!handlers) return;
    for (const handler of [...handlers]) {
      handler();
    }
  };

  const ensureReady = () => {
    if (remainingStyleErrors > 0) {
      remainingStyleErrors -= 1;
      throw new Error("Style is not done loading");
    }
  };

  const map = {
    on(event: string, handler: () => void) {
      const set = listeners.get(event) ?? new Set();
      set.add(handler);
      listeners.set(event, set);
    },
    off(event: string, handler: () => void) {
      listeners.get(event)?.delete(handler);
    },
    getSource(id: string) {
      return sources.get(id);
    },
    addSource(id: string) {
      ensureReady();
      sources.set(id, {
        setData: () => {
          emit("styledata");
        },
      });
      emit("styledata");
    },
    removeSource(id: string) {
      sources.delete(id);
      emit("styledata");
    },
    getLayer(id: string) {
      return layers.has(id) ? { id } : undefined;
    },
    addLayer(layer: { id: string }) {
      ensureReady();
      layers.add(layer.id);
      emit("styledata");
    },
    removeLayer(id: string) {
      layers.delete(id);
      emit("styledata");
    },
    moveLayer(id: string) {
      if (layers.has(id)) {
        emit("styledata");
      }
    },
    hasImage(id: string) {
      return images.has(id);
    },
    addImage(id: string) {
      images.add(id);
      emit("styledata");
    },
    removeImage(id: string) {
      images.delete(id);
      emit("styledata");
    },
    emit,
    listenerCount(event: string) {
      return listeners.get(event)?.size ?? 0;
    },
    hasLayer(id: string) {
      return layers.has(id);
    },
    hasSource(id: string) {
      return sources.has(id);
    },
    imageCount() {
      return images.size;
    },
  };

  return map;
}

describe("warnings-overlay styledata re-entrancy", () => {
  it("voorkomt RangeError (Maximum call stack size exceeded) wanneer styledata synchroon vuurt", () => {
    const stub = createReEntrantMapStub({ failFirstStyleCalls: 1 });
    const map = stub as unknown as MaplibreMap;
    const warnings = [sampleWarning()];
    const apply = vi.fn(() => {
      try {
        syncWarningOverlay(map, warnings);
        return Boolean(map.getLayer(WARNINGS_FILL_LAYER_ID));
      } catch {
        return false;
      }
    });

    const unbind = bindWarningOverlaySync(map, apply);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(stub.listenerCount("styledata")).toBe(1);

    // Triggering styledata runs apply -> syncWarningOverlay, which synchronously
    // emits styledata inside addSource / addImage / addLayer without recursing.
    expect(() => stub.emit("styledata")).not.toThrow();
    expect(apply).toHaveBeenCalledTimes(2);
    expect(stub.hasSource(WARNINGS_SOURCE_ID)).toBe(true);
    expect(stub.hasLayer(WARNINGS_FILL_LAYER_ID)).toBe(true);
    expect(stub.hasLayer(WARNINGS_LINE_LAYER_ID)).toBe(true);
    expect(stub.listenerCount("styledata")).toBe(0);
    expect(stub.listenerCount("load")).toBe(0);

    unbind();
  });

  it("voorkomt recursie ook wanneer de GeoJSON-bron al bestaat en setData styledata vuurt", () => {
    const stub = createReEntrantMapStub();
    const map = stub as unknown as MaplibreMap;
    const warnings = [sampleWarning()];

    // Pre-populate source so syncWarningOverlay takes the existing.setData() branch
    stub.addSource(WARNINGS_SOURCE_ID);

    let failedOnce = false;
    const apply = vi.fn(() => {
      if (!failedOnce) {
        failedOnce = true;
        return false;
      }
      syncWarningOverlay(map, warnings);
      return Boolean(map.getLayer(WARNINGS_FILL_LAYER_ID));
    });

    const unbind = bindWarningOverlaySync(map, apply);
    expect(() => stub.emit("styledata")).not.toThrow();
    expect(apply).toHaveBeenCalledTimes(2);
    expect(stub.listenerCount("styledata")).toBe(0);

    unbind();
  });

  it("maakt geen bronnen of hatch-afbeeldingen aan wanneer er geen waarschuwingen zijn", () => {
    const stub = createReEntrantMapStub();
    const map = stub as unknown as MaplibreMap;

    syncWarningOverlay(map, []);

    expect(stub.hasSource(WARNINGS_SOURCE_ID)).toBe(false);
    expect(stub.hasLayer(WARNINGS_FILL_LAYER_ID)).toBe(false);
    expect(stub.imageCount()).toBe(0);
  });
});

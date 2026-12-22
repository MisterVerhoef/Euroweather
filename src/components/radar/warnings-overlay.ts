import type { GeoJSONSource, Map as MaplibreMap } from "maplibre-gl";

import { WARNING_COLORS } from "@/lib/warnings/constants";
import {
  buildWarningHatchImageData,
  warningHatchKey,
  warningHatchSpecForWidth,
  type WarningHatchSpec,
} from "@/lib/warnings/hatch";
import type { WarningView } from "@/lib/warnings/types";

export const WARNINGS_SOURCE_ID = "knmi-warnings";
export const WARNINGS_FILL_LAYER_ID = "knmi-warnings-fill";
export const WARNINGS_LINE_LAYER_ID = "knmi-warnings-line";

/** One hatched pattern image per KNMI warning colour. */
const WARNING_HATCH_IMAGE_IDS = {
  yellow: "knmi-warning-hatch-yellow",
  orange: "knmi-warning-hatch-orange",
  red: "knmi-warning-hatch-red",
} as const;

/** Solid border width for the warning outline. */
const WARNING_LINE_WIDTH = 3.5;

function viewportWidth(): number {
  return typeof window !== "undefined" ? window.innerWidth : 1280;
}

const loadedHatchKeys = new WeakMap<MaplibreMap, string>();

/** Register the hatch patterns; re-add after a style reload or density change. */
function ensureWarningHatchImages(map: MaplibreMap, spec: WarningHatchSpec): void {
  const key = warningHatchKey(spec);
  const previousKey = loadedHatchKeys.get(map) ?? null;
  for (const [color, hex] of Object.entries(WARNING_COLORS) as [keyof typeof WARNING_COLORS, string][]) {
    const imageId = WARNING_HATCH_IMAGE_IDS[color];
    try {
      if (previousKey !== key && map.hasImage(imageId)) {
        map.removeImage(imageId);
      }
      if (!map.hasImage(imageId)) {
        map.addImage(imageId, buildWarningHatchImageData(hex, spec));
      }
    } catch {
      // Style not ready; syncWarningOverlay is retried on load / styledata.
    }
  }
  loadedHatchKeys.set(map, key);
}

export function warningsToFeatureCollection(warnings: WarningView[]): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const warning of warnings) {
    for (const part of warning.parts) {
      if (!part.geometry) {
        continue;
      }
      features.push({
        type: "Feature",
        id: part.id,
        properties: {
          color: part.color,
          fill: WARNING_COLORS[part.color],
          warningId: warning.id,
        },
        geometry: part.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon,
      });
    }
  }
  return { type: "FeatureCollection", features };
}

export function syncWarningOverlay(map: MaplibreMap, warnings: WarningView[]): void {
  const data = warningsToFeatureCollection(warnings);
  if (data.features.length === 0) {
    removeWarningOverlay(map);
    return;
  }

  const existing = map.getSource(WARNINGS_SOURCE_ID) as GeoJSONSource | undefined;
  if (existing) {
    existing.setData(data);
  } else {
    map.addSource(WARNINGS_SOURCE_ID, { type: "geojson", data });
  }
  // Drop the fill before swapping hatch images (MapLibre will not replace a
  // pattern that is still in use). Airier stripes on 375 keep place names
  // and chips readable.
  if (map.getLayer(WARNINGS_FILL_LAYER_ID)) {
    map.removeLayer(WARNINGS_FILL_LAYER_ID);
  }
  if (map.getLayer(WARNINGS_LINE_LAYER_ID)) {
    map.removeLayer(WARNINGS_LINE_LAYER_ID);
  }
  ensureWarningHatchImages(map, warningHatchSpecForWidth(viewportWidth()));
  map.addLayer({
    id: WARNINGS_FILL_LAYER_ID,
    type: "fill",
    source: WARNINGS_SOURCE_ID,
    paint: {
      "fill-pattern": [
        "match",
        ["get", "color"],
        "yellow",
        WARNING_HATCH_IMAGE_IDS.yellow,
        "orange",
        WARNING_HATCH_IMAGE_IDS.orange,
        "red",
        WARNING_HATCH_IMAGE_IDS.red,
        WARNING_HATCH_IMAGE_IDS.yellow,
      ],
    },
  });
  map.addLayer({
    id: WARNINGS_LINE_LAYER_ID,
    type: "line",
    source: WARNINGS_SOURCE_ID,
    paint: {
      "line-color": ["get", "fill"],
      "line-width": WARNING_LINE_WIDTH,
      "line-opacity": 1,
    },
  });
  raiseWarningOverlay(map);
}

/**
 * Safely runs an overlay sync callback against MapLibre `load` / `styledata`
 * events without synchronous re-entrancy. MapLibre emits `styledata`
 * synchronously inside `addSource`, `setData`, `addImage`, `addLayer`, and
 * `removeLayer`; detaching listeners before invoking `apply` and guarding
 * re-entry prevents `RangeError: Maximum call stack size exceeded`.
 */
export function bindWarningOverlaySync(
  map: Pick<MaplibreMap, "on" | "off">,
  apply: () => boolean,
): () => void {
  let applying = false;
  let disposed = false;

  const runApply = (): boolean => {
    if (disposed || applying) {
      return false;
    }
    applying = true;
    try {
      return apply();
    } finally {
      applying = false;
    }
  };

  const onStyleData = () => {
    if (disposed || applying) {
      return;
    }
    map.off("load", onStyleData);
    map.off("styledata", onStyleData);
    if (!runApply() && !disposed) {
      map.on("load", onStyleData);
      map.on("styledata", onStyleData);
    }
  };

  if (!runApply() && !disposed) {
    map.on("load", onStyleData);
    map.on("styledata", onStyleData);
  }

  return () => {
    disposed = true;
    map.off("load", onStyleData);
    map.off("styledata", onStyleData);
  };
}

/** Keep the warning fill above later overlays such as the radar. */
export function raiseWarningOverlay(map: MaplibreMap): void {
  try {
    if (map.getLayer(WARNINGS_FILL_LAYER_ID)) {
      map.moveLayer(WARNINGS_FILL_LAYER_ID);
    }
    if (map.getLayer(WARNINGS_LINE_LAYER_ID)) {
      map.moveLayer(WARNINGS_LINE_LAYER_ID);
    }
  } catch {
    // Style not ready.
  }
}

export function removeWarningOverlay(map: MaplibreMap): void {
  try {
    if (map.getLayer(WARNINGS_LINE_LAYER_ID)) {
      map.removeLayer(WARNINGS_LINE_LAYER_ID);
    }
    if (map.getLayer(WARNINGS_FILL_LAYER_ID)) {
      map.removeLayer(WARNINGS_FILL_LAYER_ID);
    }
    if (map.getSource(WARNINGS_SOURCE_ID)) {
      map.removeSource(WARNINGS_SOURCE_ID);
    }
  } catch {
    // Style already gone.
  }
}

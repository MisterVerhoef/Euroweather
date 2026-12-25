import type {
  ImageSource as MaplibreImageSource,
  Map as MaplibreMap,
} from "maplibre-gl";

import {
  RADAR_LAYER_ID,
  RADAR_OVERLAY_OPACITY,
  RADAR_SOURCE_ID,
} from "@/lib/radar/map-style";
import { HILLSHADE_LAYER_ID } from "@/lib/radar/terrain";

type RadarFrameMap = Pick<
  MaplibreMap,
  "getStyle" | "isStyleLoaded" | "getSource" | "addSource" | "getLayer" | "addLayer" | "removeLayer" | "removeSource"
>;

export type RadarImageCoordinates = [
  [number, number],
  [number, number],
  [number, number],
  [number, number],
];

/**
 * Safely apply or update the KNMI radar image overlay on a MapLibre map.
 * Returns `true` when the source was updated or created, and `false` when the
 * map style is unavailable (null, loading, or already removed) so callers can
 * defer until the style is ready without throwing.
 */
export function applyRadarFrameOverlay(
  map: RadarFrameMap,
  url: string,
  coordinates: RadarImageCoordinates,
  onLayerAdded?: () => void,
): boolean {
  try {
    if (!map.getStyle()) {
      return false;
    }
    const existing = map.getSource(RADAR_SOURCE_ID) as
      | MaplibreImageSource
      | undefined;
    if (existing) {
      existing.updateImage({ url, coordinates });
      return true;
    }
    if (!map.isStyleLoaded()) {
      return false;
    }
    map.addSource(RADAR_SOURCE_ID, {
      type: "image",
      url,
      coordinates,
    });
    map.addLayer(
      {
        id: RADAR_LAYER_ID,
        type: "raster",
        source: RADAR_SOURCE_ID,
        paint: {
          "raster-opacity": RADAR_OVERLAY_OPACITY,
          "raster-fade-duration": 0,
        },
      },
      // Relief shading stays above the radar so slopes remain readable.
      map.getLayer(HILLSHADE_LAYER_ID) ? HILLSHADE_LAYER_ID : undefined,
    );
    onLayerAdded?.();
    return true;
  } catch {
    return false;
  }
}

/**
 * Safely remove the KNMI radar overlay if the map style is still active.
 */
export function removeRadarFrameOverlay(map: RadarFrameMap): void {
  try {
    if (!map.getStyle()) {
      return;
    }
    if (map.getLayer(RADAR_LAYER_ID)) {
      map.removeLayer(RADAR_LAYER_ID);
    }
    if (map.getSource(RADAR_SOURCE_ID)) {
      map.removeSource(RADAR_SOURCE_ID);
    }
  } catch {
    // Style not ready or map already removed — nothing to remove.
  }
}

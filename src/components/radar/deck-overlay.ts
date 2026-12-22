import type { IControl, Map as MaplibreMap } from "maplibre-gl";

import {
  atmosphereArrowColor,
  atmosphereArrowSize,
  windArrowAngleDeg,
} from "@/lib/atmosphere/samples";
import type { AtmosphereSample } from "@/lib/atmosphere/types";
import { cloudCellPolygon, cloudFillColor } from "@/lib/clouds/samples";
import type { CloudSample } from "@/lib/clouds/types";
import {
  BUILDINGS_MAX_MEMORY_MB,
  BUILDINGS_MAX_REQUESTS,
  BUILDINGS_MAX_SCREEN_SPACE_ERROR,
  PDOK_BUILDINGS_TILESET_URL,
} from "@/lib/radar/terrain";

const BUILDINGS_LAYER_ID = "pdok-buildings";
const CLOUDS_LAYER_ID = "knmi-cloud-cover";
const ATMOSPHERE_LAYER_ID = "atmosphere-wind-arrows";

type DeckOverlay = IControl & {
  setProps: (props: { layers: unknown[] }) => void;
};

export type BuildingsTileset = {
  isLoaded: () => boolean;
};

export type BuildingsCallbacks = {
  onBuildingsTileLoad?: () => void;
  onBuildingsTileset?: (tileset: BuildingsTileset) => void;
  onBuildingsError?: () => void;
};

type DeckSlot = "clouds" | "buildings" | "atmosphere";

type SharedDeckState = {
  overlay: DeckOverlay | null;
  holder: HTMLElement | null;
  detached: boolean;
  slots: Record<DeckSlot, unknown | null>;
  slotSeq: Record<DeckSlot, number>;
  mountPromise: Promise<DeckOverlay | null> | null;
};

type MaplibreDeckModule = {
  MapLibreOverlay: new (props: { interleaved: boolean; layers: unknown[] }) => DeckOverlay;
};

type LayersDeckModule = {
  IconLayer: new (props: Record<string, unknown>) => unknown;
  SolidPolygonLayer: new (props: Record<string, unknown>) => unknown;
};

type BuildingsDeckModules = {
  Tile3DLayer: new (props: Record<string, unknown>) => unknown;
  Tiles3DLoader: unknown;
};

let maplibreDeckPromise: Promise<MaplibreDeckModule> | null = null;
let layersDeckPromise: Promise<LayersDeckModule> | null = null;
let buildingsDeckPromise: Promise<BuildingsDeckModules> | null = null;
let arrowIconUrl: string | null = null;

const states = new WeakMap<MaplibreMap, SharedDeckState>();

function getState(map: MaplibreMap): SharedDeckState {
  let state = states.get(map);
  if (!state) {
    state = {
      overlay: null,
      holder: null,
      detached: false,
      slots: { clouds: null, buildings: null, atmosphere: null },
      slotSeq: { clouds: 0, buildings: 0, atmosphere: 0 },
      mountPromise: null,
    };
    states.set(map, state);
  }
  return state;
}

function loadMaplibreDeck(): Promise<MaplibreDeckModule> {
  if (!maplibreDeckPromise) {
    maplibreDeckPromise = import("@deck.gl/maplibre").then((mod) => ({
      MapLibreOverlay: mod.MapLibreOverlay as MaplibreDeckModule["MapLibreOverlay"],
    }));
  }
  return maplibreDeckPromise;
}

function loadLayersDeck(): Promise<LayersDeckModule> {
  if (!layersDeckPromise) {
    layersDeckPromise = import("@deck.gl/layers").then((mod) => ({
      IconLayer: mod.IconLayer as LayersDeckModule["IconLayer"],
      SolidPolygonLayer: mod.SolidPolygonLayer as LayersDeckModule["SolidPolygonLayer"],
    }));
  }
  return layersDeckPromise;
}

function loadBuildingsDeck(): Promise<BuildingsDeckModules> {
  if (!buildingsDeckPromise) {
    buildingsDeckPromise = Promise.all([
      import("@deck.gl/geo-layers"),
      import("@loaders.gl/3d-tiles"),
    ]).then(([geoLayers, tiles]) => ({
      Tile3DLayer: geoLayers.Tile3DLayer as BuildingsDeckModules["Tile3DLayer"],
      Tiles3DLoader: tiles.Tiles3DLoader,
    }));
  }
  return buildingsDeckPromise;
}

function orderedLayers(slots: SharedDeckState["slots"]): unknown[] {
  const layers: unknown[] = [];
  if (slots.clouds) layers.push(slots.clouds);
  if (slots.buildings) layers.push(slots.buildings);
  if (slots.atmosphere) layers.push(slots.atmosphere);
  return layers;
}

function syncHolderAttributes(holder: HTMLElement | null, slots: SharedDeckState["slots"]): void {
  if (!holder) return;
  holder.classList.toggle("deck-clouds-overlay", Boolean(slots.clouds));
  const hasAtmosphere = Boolean(slots.atmosphere);
  holder.classList.toggle("deck-atmosphere-overlay", hasAtmosphere);
  if (hasAtmosphere) {
    holder.setAttribute("data-testid", "atmosphere-overlay");
  } else {
    holder.removeAttribute("data-testid");
  }
}

/**
 * Reparent the single shared deck.gl overlay container into MapLibre's canvas
 * host (z-index 1, under station chips and location pin) so all deck.gl layers
 * cover the full map viewport from a single WebGL context.
 */
function placeSharedHolder(
  map: MaplibreMap,
  holder: HTMLElement,
  slots: SharedDeckState["slots"],
): boolean {
  const host = map.getCanvasContainer();
  if (!host) return false;
  holder.classList.add("deck-map-overlay");
  holder.style.left = "0";
  holder.style.top = "0";
  holder.style.zIndex = "1";
  holder.style.pointerEvents = "none";
  syncHolderAttributes(holder, slots);
  if (holder.parentElement !== host) {
    host.appendChild(holder);
  }
  return holder.parentElement === host;
}

function findDeckHolder(map: MaplibreMap, before: Set<Element>): HTMLElement | null {
  const nodes = Array.from(
    map.getContainer().querySelectorAll<HTMLElement>(".deck-widget-container"),
  );
  return nodes.find((node) => !before.has(node)) ?? null;
}

async function ensureOverlay(map: MaplibreMap, state: SharedDeckState): Promise<DeckOverlay | null> {
  if (state.overlay) return state.overlay;
  if (state.mountPromise) return state.mountPromise;

  state.detached = false;
  state.mountPromise = loadMaplibreDeck()
    .then(({ MapLibreOverlay }) => {
      if (state.detached || orderedLayers(state.slots).length === 0) {
        return null;
      }
      const before = new Set(
        Array.from(map.getContainer().querySelectorAll(".deck-widget-container")),
      );
      const overlay = new MapLibreOverlay({
        interleaved: false,
        layers: orderedLayers(state.slots),
      });
      map.addControl(overlay);
      state.overlay = overlay;
      state.holder = findDeckHolder(map, before);

      if (state.holder && placeSharedHolder(map, state.holder, state.slots)) {
        return overlay;
      }
      let frames = 0;
      const retry = () => {
        if (state.detached || !state.overlay) return;
        if (!state.holder) {
          state.holder = findDeckHolder(map, before);
        }
        if (state.holder && placeSharedHolder(map, state.holder, state.slots)) return;
        if (frames >= 30) return;
        frames += 1;
        requestAnimationFrame(retry);
      };
      requestAnimationFrame(retry);
      return overlay;
    })
    .finally(() => {
      state.mountPromise = null;
    });

  return state.mountPromise;
}

function teardownOverlay(map: MaplibreMap, state: SharedDeckState): void {
  state.detached = true;
  const overlay = state.overlay;
  const holder = state.holder;
  state.overlay = null;
  state.holder = null;
  if (overlay) {
    try {
      overlay.setProps({ layers: [] });
    } catch {
      // already detached
    }
    try {
      map.removeControl(overlay);
    } catch {
      // map torn down
    }
  }
  try {
    holder?.remove();
  } catch {
    // already detached
  }
}

async function commitSlots(map: MaplibreMap, state: SharedDeckState): Promise<void> {
  const layers = orderedLayers(state.slots);
  if (layers.length === 0) {
    teardownOverlay(map, state);
    return;
  }
  const overlay = await ensureOverlay(map, state);
  if (!overlay || state.detached) return;
  const currentLayers = orderedLayers(state.slots);
  if (currentLayers.length === 0) {
    teardownOverlay(map, state);
    return;
  }
  overlay.setProps({ layers: currentLayers });
  syncHolderAttributes(state.holder, state.slots);
}

function arrowIcon(): string {
  if (arrowIconUrl) return arrowIconUrl;
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.translate(size / 2, size / 2);
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(13, 10);
  ctx.lineTo(3.5, 5);
  ctx.lineTo(3.5, 28);
  ctx.lineTo(-3.5, 28);
  ctx.lineTo(-3.5, 5);
  ctx.lineTo(-13, 10);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "rgba(20, 30, 40, 0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();
  arrowIconUrl = canvas.toDataURL("image/png");
  return arrowIconUrl;
}

/** Mount, update, or remove the 3D PDOK buildings layer in the shared deck overlay. */
export async function setBuildingsDeckLayer(
  map: MaplibreMap,
  callbacks: BuildingsCallbacks | null,
): Promise<boolean> {
  const state = getState(map);
  const seq = ++state.slotSeq.buildings;
  if (!callbacks) {
    state.slots.buildings = null;
    await commitSlots(map, state);
    return false;
  }
  if (state.slots.buildings) {
    return true;
  }
  const modules = await loadBuildingsDeck();
  if (seq !== state.slotSeq.buildings) return false;
  state.slots.buildings = new modules.Tile3DLayer({
    id: BUILDINGS_LAYER_ID,
    data: PDOK_BUILDINGS_TILESET_URL,
    loader: modules.Tiles3DLoader,
    opacity: 1,
    pickable: false,
    loadOptions: {
      "3d-tiles": { isTileset: true },
      tileset: {
        throttleRequests: true,
        maxRequests: BUILDINGS_MAX_REQUESTS,
        maximumMemoryUsage: BUILDINGS_MAX_MEMORY_MB,
        maximumScreenSpaceError: BUILDINGS_MAX_SCREEN_SPACE_ERROR,
      },
    },
    onTilesetLoad: (tileset: BuildingsTileset) => callbacks.onBuildingsTileset?.(tileset),
    onTileLoad: callbacks.onBuildingsTileLoad,
    onTilesetError: callbacks.onBuildingsError,
  });
  await commitSlots(map, state);
  return seq === state.slotSeq.buildings;
}

/** Mount, update, or remove the clouds polygon layer in the shared deck overlay. */
export async function setCloudsDeckLayer(
  map: MaplibreMap,
  samples: CloudSample[],
  map3d: boolean,
): Promise<boolean> {
  const state = getState(map);
  const seq = ++state.slotSeq.clouds;
  if (samples.length === 0) {
    state.slots.clouds = null;
    await commitSlots(map, state);
    return false;
  }
  const modules = await loadLayersDeck();
  if (seq !== state.slotSeq.clouds) return false;
  state.slots.clouds = new modules.SolidPolygonLayer({
    id: CLOUDS_LAYER_ID,
    data: samples,
    filled: true,
    extruded: false,
    wireframe: false,
    getPolygon: (d: CloudSample) =>
      cloudCellPolygon(d.longitude, d.latitude, map3d ? d.heightM : 0),
    getFillColor: (d: CloudSample) => cloudFillColor(d.coverPct),
    parameters: { depthTest: map3d, depthMask: false },
    pickable: false,
    updateTriggers: { getPolygon: map3d },
  });
  await commitSlots(map, state);
  return seq === state.slotSeq.clouds;
}

/** Mount, update, or remove the atmosphere wind-arrow layer in the shared deck overlay. */
export async function setAtmosphereDeckLayer(
  map: MaplibreMap,
  samples: AtmosphereSample[],
): Promise<boolean> {
  const state = getState(map);
  const seq = ++state.slotSeq.atmosphere;
  if (samples.length === 0) {
    state.slots.atmosphere = null;
    await commitSlots(map, state);
    return false;
  }
  const modules = await loadLayersDeck();
  if (seq !== state.slotSeq.atmosphere) return false;
  state.slots.atmosphere = new modules.IconLayer({
    id: ATMOSPHERE_LAYER_ID,
    data: samples,
    pickable: false,
    billboard: false,
    getPosition: (d: AtmosphereSample) => [d.longitude, d.latitude, d.heightM],
    getIcon: () => "arrow",
    iconAtlas: arrowIcon(),
    iconMapping: {
      arrow: { x: 0, y: 0, width: 64, height: 64, anchorY: 32, mask: true },
    },
    getAngle: (d: AtmosphereSample) => windArrowAngleDeg(d.windDirectionDeg),
    getSize: (d: AtmosphereSample) => atmosphereArrowSize(d.windSpeedKmh),
    getColor: (d: AtmosphereSample) => atmosphereArrowColor(d.temperatureC),
    sizeUnits: "pixels",
    sizeMinPixels: 16,
    sizeMaxPixels: 44,
    parameters: { depthTest: false },
  });
  await commitSlots(map, state);
  return seq === state.slotSeq.atmosphere;
}

/** Tear down the shared deck.gl overlay and cancel any pending slot mounts. */
export function unmountAllDeckOverlays(map: MaplibreMap | null): void {
  if (!map) return;
  const state = states.get(map);
  if (!state) return;
  state.slotSeq.clouds += 1;
  state.slotSeq.buildings += 1;
  state.slotSeq.atmosphere += 1;
  state.slots.clouds = null;
  state.slots.buildings = null;
  state.slots.atmosphere = null;
  teardownOverlay(map, state);
}

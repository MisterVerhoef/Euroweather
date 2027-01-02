"use client";

import { MODEL_GRID_LABEL, MODEL_GRID_ZOOM_HINT } from "@/lib/model-grid/constants";
import { formatAmsterdamClock } from "@/lib/weather/format";

import { MapLayerToggle, type MapLayerStatus } from "./MapLayerToggle";

export type ModelLayerStatus = MapLayerStatus;

type ModelLayerToggleProps = {
  on: boolean;
  status: ModelLayerStatus;
  validTime: string | null;
  summary: string | null;
  zoomHidden: boolean;
  onToggle: () => void;
  mapFirst?: boolean;
};

export function ModelLayerToggle({
  on,
  status,
  validTime,
  summary,
  zoomHidden,
  onToggle,
  mapFirst,
}: ModelLayerToggleProps) {
  const hour = on && status === "ready" && validTime ? formatAmsterdamClock(validTime) : null;
  const captionText = !on
    ? "Temperatuur volgens het weermodel"
    : status === "loading"
      ? "Verwachting (model) laden…"
      : status === "unavailable"
        ? "Verwachting (model) tijdelijk niet beschikbaar"
        : zoomHidden
          ? MODEL_GRID_ZOOM_HINT
          : "Uurwaarde van het model · geen meting";

  return (
    <MapLayerToggle
      on={on}
      label={MODEL_GRID_LABEL}
      hour={hour}
      caption={
        // In map-first mode the zoom hint is rendered as a floating pill over
        // the map (by RainRadarSection, class .model-zoom-hint), never as a
        // caption inside the bar: a caption that appears/disappears would
        // change the chrome height and with it the map fit padding.
        on && status === "ready" && zoomHidden && !mapFirst ? (
          <span data-testid="model-zoom-hint">{captionText}</span>
        ) : (
          captionText
        )
      }
      captionId="model-layer-caption"
      containerClassName={`model-layer flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${mapFirst ? "model-layer--map-first" : ""}`}
      containerTestId="model-layer"
      buttonClassName="model-layer-toggle"
      buttonTestId="model-layer-toggle"
      labelTestId="model-layer-toggle-label"
      captionTestId="model-layer-caption"
      // Map-first: the caption never joins the bar on mobile (max-lg:hidden),
      // and while zoomHidden it stays out of the bar on every viewport — the
      // floating pill carries the hint — so the chrome height cannot jump.
      captionClassName={mapFirst ? (zoomHidden ? "hidden" : "max-lg:hidden") : ""}
      leadingVisual={
        <span className="model-layer-swatch" aria-hidden>
          7°
        </span>
      }
      srStatus={
        <span className="sr-only" role="status" data-testid="model-layer-summary">
          {on && status === "ready" && summary
            ? zoomHidden
              ? `${MODEL_GRID_ZOOM_HINT}.`
              : summary
            : ""}
        </span>
      }
      onToggle={onToggle}
    />
  );
}

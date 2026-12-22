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
        on && status === "ready" && zoomHidden ? (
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
      captionClassName={mapFirst && !zoomHidden ? "max-lg:hidden" : ""}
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

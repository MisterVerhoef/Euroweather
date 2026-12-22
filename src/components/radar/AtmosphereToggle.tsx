"use client";

import {
  ATMOSPHERE_HEIGHT_LEVELS,
  ATMOSPHERE_LABEL,
  ATMOSPHERE_PRESSURE_LEVELS,
  atmosphereLevelById,
  atmosphereLevelCaption,
  type AtmosphereLevel,
} from "@/lib/atmosphere/constants";
import { formatModelHourNl } from "@/lib/weather/format";

import { MapLayerToggle, type MapLayerStatus } from "./MapLayerToggle";

export type AtmosphereLayerStatus = MapLayerStatus;

type AtmosphereToggleProps = {
  on: boolean;
  status: AtmosphereLayerStatus;
  levelId: string;
  validTime: string | null;
  onToggle: () => void;
  onLevelChange: (levelId: string) => void;
  mapFirst?: boolean;
};

const optionLabel = (level: AtmosphereLevel) => `${level.shortLabel} · ${level.domainLabel}`;

export function AtmosphereToggle({
  on,
  status,
  levelId,
  validTime,
  onToggle,
  onLevelChange,
  mapFirst,
}: AtmosphereToggleProps) {
  const level = atmosphereLevelById(levelId);
  const hour = on && status === "ready" && validTime ? formatModelHourNl(validTime) : null;
  const levelCaption = on && status === "ready" && level ? atmosphereLevelCaption(level) : null;
  const caption = !on
    ? "Wind en temperatuur op hoogte"
    : status === "loading"
      ? "Atmosfeer laden…"
      : status === "unavailable"
        ? "Atmosfeer tijdelijk niet beschikbaar"
        : (levelCaption ?? "");

  return (
    <MapLayerToggle
      on={on}
      label={ATMOSPHERE_LABEL}
      hour={hour}
      caption={caption}
      captionId="atmosphere-layer-caption"
      containerClassName={`atmosphere-layer flex items-center gap-x-2 gap-y-1 text-xs ${mapFirst ? "atmosphere-layer--map-first max-lg:flex-nowrap" : "flex-wrap"}`}
      containerTestId="atmosphere-layer"
      buttonClassName="atmosphere-layer-toggle"
      buttonTestId="atmosphere-toggle"
      labelTestId="atmosphere-toggle-label"
      captionTestId="atmosphere-caption"
      captionClassName={`${mapFirst ? "max-lg:hidden" : ""} ${levelCaption ? "lg:hidden" : ""}`}
      ariaLabel={hour ? `${ATMOSPHERE_LABEL}, ${hour}` : undefined}
      hideHourOnMobile={Boolean(mapFirst)}
      onToggle={onToggle}
      controls={
        on ? (
          <label className="atmosphere-level-label">
            <span className="sr-only">Hoogte of drukvlak</span>
            <select
              className="map-layer-select atmosphere-level-select focus-ring"
              value={levelId}
              onChange={(event) => onLevelChange(event.target.value)}
              data-testid="atmosphere-level"
              aria-label="Hoogte of drukvlak van de atmosfeerlaag"
            >
              <optgroup label="NL-model (2 km)">
                {ATMOSPHERE_HEIGHT_LEVELS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {optionLabel(item)}
                  </option>
                ))}
              </optgroup>
              <optgroup label="5,5 km-model">
                {ATMOSPHERE_PRESSURE_LEVELS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {optionLabel(item)}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
        ) : null
      }
    />
  );
}

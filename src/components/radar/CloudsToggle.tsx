"use client";

import {
  CLOUD_BANDS,
  CLOUDS_LABEL,
  cloudBandById,
  cloudBandCaption,
} from "@/lib/clouds/constants";
import { useMediaQuery } from "@/lib/use-media-query";
import { formatModelHourNl } from "@/lib/weather/format";

import { MapLayerToggle, type MapLayerStatus } from "./MapLayerToggle";

export type CloudsLayerStatus = MapLayerStatus;

type CloudsToggleProps = {
  on: boolean;
  status: CloudsLayerStatus;
  bandId: string;
  validTime: string | null;
  onToggle: () => void;
  onBandChange: (bandId: string) => void;
  mapFirst?: boolean;
};

export function CloudsToggle({
  on,
  status,
  bandId,
  validTime,
  onToggle,
  onBandChange,
  mapFirst,
}: CloudsToggleProps) {
  const band = cloudBandById(bandId);
  const isDesktopLayout = useMediaQuery("(min-width: 1024px)");
  const hour = on && status === "ready" && validTime ? formatModelHourNl(validTime) : null;
  const bandCaption = on && status === "ready" && band ? cloudBandCaption(band) : null;
  const caption = !on
    ? "Lage, middelhoge of hoge bewolking"
    : status === "loading"
      ? "Bewolking laden…"
      : status === "unavailable"
        ? "Bewolking tijdelijk niet beschikbaar"
        : (bandCaption ?? "");

  return (
    <MapLayerToggle
      on={on}
      label={CLOUDS_LABEL}
      hour={hour}
      caption={caption}
      captionId="cloud-layer-caption"
      containerClassName={`cloud-layer flex items-center gap-x-2 gap-y-1 text-xs ${mapFirst ? "cloud-layer--map-first max-lg:flex-nowrap" : "flex-wrap"}`}
      containerTestId="cloud-layer"
      buttonClassName="cloud-layer-toggle"
      buttonTestId="clouds-toggle"
      labelTestId="clouds-toggle-label"
      captionTestId="clouds-caption"
      captionClassName={`${mapFirst ? "max-lg:hidden" : ""} ${bandCaption ? "lg:hidden" : ""}`}
      ariaLabel={hour ? `${CLOUDS_LABEL}, ${hour}` : undefined}
      hideHourOnMobile={Boolean(mapFirst)}
      onToggle={onToggle}
      controls={
        on ? (
          <label className="cloud-band-label">
            <span className="sr-only">Wolklaag</span>
            <select
              className="map-layer-select cloud-band-select focus-ring"
              value={bandId}
              onChange={(event) => onBandChange(event.target.value)}
              data-testid="clouds-band"
              aria-label="Wolklaag: laag, midden of hoog"
            >
              {CLOUD_BANDS.map((item) => (
                <option key={item.id} value={item.id}>
                  {isDesktopLayout ? item.longLabel : item.shortLabel}
                </option>
              ))}
            </select>
          </label>
        ) : null
      }
    />
  );
}

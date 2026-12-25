"use client";

import { useState } from "react";

import type { MapStation, StationObservationResponse } from "@/lib/station/types";
import type { RegionScope } from "@/lib/region/constants";
import { formatDistanceKmNl } from "@/lib/weather/format";
import type { WarningView, WarningsStatus } from "@/lib/warnings/types";
import type { WeatherForecastResponse } from "@/lib/weather/types";
import type { WindSectorCode } from "@/lib/weather/wind-rose";

import { AirQualityCard } from "../AirQualityCard";
import { AppAlert } from "../AppAlert";
import { CurrentWeatherCard } from "../CurrentWeatherCard";
import { Forecast48h } from "../Forecast48h";
import { MeasuredWeatherCard } from "../MeasuredWeatherCard";
import { OutdoorAdviceBar } from "../OutdoorAdviceBar";
import { Precipitation2hChart } from "../Precipitation2hChart";
import { StationDataNotice } from "../StationDataNotice";
import { StaleDataNotice } from "../StaleDataNotice";
import { UvIndexCard } from "../UvIndexCard";
import { WeatherErrorBanner } from "../WeatherErrorBanner";
import { WeatherSkeleton } from "../WeatherSkeleton";
import { WeatherSourceCredits } from "./WeatherSourceCredits";
import { WeatherWarnings } from "../WeatherWarningCard";
import { WindRoseCard } from "../WindRoseCard";

type WeatherFetchError = {
  code: import("@/lib/weather/types").WeatherErrorCode | "offline";
  message: string;
};

type WeatherDetailsContentProps = {
  location: { name: string; latitude: number; longitude: number } | null;
  forecast: WeatherForecastResponse | null;
  loading: boolean;
  error: WeatherFetchError | null;
  stale: boolean;
  stationData: StationObservationResponse | null;
  stationNotice: string | null;
  /** Station picked on the map (shown instead of the nearest one). */
  selectedStation?: MapStation | null;
  /** Id of the nearest station, to detect a non-nearest selection. */
  nearestStationId?: string | null;
  onClearSelectedStation?: () => void;
  showInitialLoadOverlay: boolean;
  onRetryWeather?: () => void;
  onDomainSearchFocus?: () => void;
  forecastLayout?: "default" | "panel";
  warningsStatus?: WarningsStatus | null;
  warnings?: WarningView[];
  /** Shared radar moment («t») on screen; the card is not «Nu» then. */
  sharedMoment?: string | null;
  region?: RegionScope;
};

export function WeatherDetailsContent({
  location,
  forecast,
  loading,
  error,
  stale,
  stationData,
  stationNotice,
  selectedStation,
  nearestStationId,
  onClearSelectedStation,
  showInitialLoadOverlay,
  onRetryWeather,
  onDomainSearchFocus,
  forecastLayout = "default",
  warningsStatus = null,
  warnings = [],
  sharedMoment = null,
  region = "nl",
}: WeatherDetailsContentProps) {
  const locationKey = location
    ? `${location.latitude.toFixed(4)},${location.longitude.toFixed(4)}`
    : "";
  const [sectorSelection, setSectorSelection] = useState<{
    locationKey: string;
    sector: WindSectorCode | null;
  }>({ locationKey, sector: null });

  const selectedWindSector =
    sectorSelection.locationKey === locationKey ? sectorSelection.sector : null;

  const handleSelectWindSector = (sector: WindSectorCode | null) => {
    setSectorSelection({ locationKey, sector });
  };

  const [activeNavSection, setActiveNavSection] = useState<string>("now");

  const scrollToElementId = (elementId: string, sectionKey?: string) => {
    if (sectionKey) {
      setActiveNavSection(sectionKey);
    }
    if (typeof document === "undefined") return;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = reducedMotion ? "auto" : "smooth";

    if (sectionKey === "now") {
      const scrollHost =
        document.querySelector(".weather-side-panel__scroll") ??
        document.querySelector(".weather-bottom-sheet__body");
      if (scrollHost && typeof scrollHost.scrollTo === "function") {
        scrollHost.scrollTo({ top: 0, behavior });
        return;
      }
    }

    const el = document.getElementById(elementId);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({
        behavior,
        block: "start",
      });
    }
  };

  const handleJumpToForecast = () => {
    scrollToElementId("panel-forecast-section", "forecast");
  };

  const showSkeleton = location && loading && !forecast;
  const showContent = location && forecast;
  const showSelectedStationNote = Boolean(
    selectedStation &&
      location &&
      selectedStation.id !== nearestStationId,
  );

  const isPanel = forecastLayout === "panel";
  const stackGapClass = isPanel ? "gap-3.5" : "gap-5";

  return (
    <div
      className={`flex flex-col ${stackGapClass}`}
      data-testid="weather-details-content"
    >
      {!location ? (
        <p className="text-sm text-[var(--muted)]" data-testid="weather-prompt">
          Zoek een plaats of gebruik je locatie om het actuele weer te zien.
        </p>
      ) : null}

      {showSkeleton ? <WeatherSkeleton /> : null}

      {error?.code === "out_of_domain" ? (
        <AppAlert message={error.message} testId="weather-domain-alert">
          <button
            type="button"
            className="focus-ring text-left font-medium underline decoration-[var(--error-fg)] underline-offset-2"
            onClick={onDomainSearchFocus}
          >
            {region === "eu" ? "Zoek een stad in Europa" : "Zoek een plaats in Nederland"}
          </button>
        </AppAlert>
      ) : null}

      {error && error.code !== "out_of_domain" ? (
        <WeatherErrorBanner
          message={error.message}
          onRetry={onRetryWeather}
        />
      ) : null}

      <StaleDataNotice visible={Boolean(showContent && stale)} />

      {showContent ? (
        <div
          className={`flex flex-col ${stackGapClass} ${showInitialLoadOverlay ? "opacity-60" : ""}`}
          aria-busy={showInitialLoadOverlay || undefined}
        >
          {isPanel ? (
            <nav
              aria-label="Snel naar onderdeel"
              className="weather-panel-quicknav"
              data-testid="panel-quick-nav"
            >
              {[
                { key: "now", label: "Nu", targetId: "panel-now-section" },
                { key: "forecast", label: "Verwachting", targetId: "panel-forecast-section" },
                { key: "uv-wind", label: "UV & Wind", targetId: "panel-uv-wind-section" },
                { key: "extra", label: "Meting & Lucht", targetId: "panel-extra-section" },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => scrollToElementId(item.targetId, item.key)}
                  data-active={activeNavSection === item.key ? "true" : undefined}
                  data-testid={`panel-quick-nav-${item.key}`}
                  className="weather-panel-quicknav__link focus-ring"
                >
                  {item.label}
                </button>
              ))}
            </nav>
          ) : null}

          <div
            id="panel-now-section"
            className={`scroll-mt-14 flex flex-col ${stackGapClass}`}
          >
            <WeatherWarnings
              status={warningsStatus}
              warnings={warnings}
              location={location}
            />
            <CurrentWeatherCard
              placeName={location.name}
              forecast={forecast}
              sharedMoment={sharedMoment}
            />
            <OutdoorAdviceBar
              forecast={forecast}
              onJumpToForecast={handleJumpToForecast}
            />
            <Precipitation2hChart forecast={forecast} />
          </div>
          <div id="panel-forecast-section" className="scroll-mt-14">
            <Forecast48h
              forecast={forecast}
              layout={forecastLayout}
              selectedWindSector={selectedWindSector}
              onClearWindSector={() => handleSelectWindSector(null)}
            />
          </div>
          <div
            id="panel-uv-wind-section"
            className={`scroll-mt-14 flex flex-col ${stackGapClass}`}
          >
            <UvIndexCard uvIndex={forecast.uvIndex} />
            <WindRoseCard
              forecast={forecast}
              selectedSector={selectedWindSector}
              onSelectSector={handleSelectWindSector}
              onJumpToForecast={handleJumpToForecast}
            />
          </div>
          <div
            id="panel-extra-section"
            className={`scroll-mt-14 flex flex-col ${stackGapClass}`}
          >
            {showSelectedStationNote && selectedStation && location ? (
              <div
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[var(--border)] bg-[var(--background)]/80 px-3 py-2 text-sm"
                data-testid="station-selected-note"
              >
                <p className="text-[var(--muted)]">
                  Gekozen op kaart:{" "}
                  <span className="font-semibold text-[var(--foreground)]">
                    {selectedStation.name}
                  </span>{" "}
                  ·{" "}
                  {formatDistanceKmNl(stationData?.station.distanceKm ?? 0)} van{" "}
                  {location.name}
                </p>
                <button
                  type="button"
                  className="focus-ring rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-1 text-xs font-medium"
                  data-testid="station-reset"
                  onClick={onClearSelectedStation}
                >
                  Terug naar dichtstbijzijnde
                </button>
              </div>
            ) : null}
            {stationData ? (
              <MeasuredWeatherCard data={stationData} />
            ) : stationNotice ? (
              <StationDataNotice message={stationNotice} />
            ) : null}
            <AirQualityCard
              latitude={location.latitude}
              longitude={location.longitude}
              region={region}
            />
          </div>
        </div>
      ) : null}

      <WeatherSourceCredits compact />
    </div>
  );
}
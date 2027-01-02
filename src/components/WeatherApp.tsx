"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createPortal } from "react-dom";

import { quantizeCoordForCache } from "@/lib/http/coord-cache-key";
import { mapFitPaddingForLayout } from "@/lib/radar/map-fit-padding";
import { useMediaQuery } from "@/lib/use-media-query";
import { usePersistentFlag, usePersistentString } from "@/lib/use-persistent-flag";
import { TOP_PANEL_COLLAPSED_KEY } from "@/lib/ui-prefs";

import {
  buildLocationSearchParams,
  buildShareUrl,
  isInModelDomain,
  parseLocationFromSearchParams,
  parseSharedTimeFromSearchParams,
  readSavedLocation,
  writeSavedLocation,
  type ChosenLocation,
} from "@/lib/location/persist";
import {
  parseRegionParam,
  REGION_STORAGE_KEY,
  type RegionScope,
} from "@/lib/region/constants";
import type { EuCitiesResponse, EuCityWeather } from "@/lib/region/eu-cities";
import {
  resolveWeatherErrorMessage,
  weatherErrorAllowsRetry,
} from "@/lib/weather/errors-client";
import type {
  MapStation,
  StationObservationResponse,
  StationsResponse,
} from "@/lib/station/types";
import {
  freshestMeasurement,
  nearestMeasuringStation,
  stationToResponse,
} from "@/lib/station/map-stations";
import { highestWarningColor } from "./WeatherWarningCard";
import type { WarningView, WarningsResponse, WarningsStatus } from "@/lib/warnings/types";
import type { WeatherErrorBody, WeatherForecastResponse } from "@/lib/weather/types";

import { IconClose } from "./icons/ChromeIcons";
import { GeolocationAlert } from "./GeolocationAlert";
import { Toast } from "./Toast";
import { GeolocationButton } from "./GeolocationButton";
import { LocationSearch } from "./LocationSearch";
import {
  FavoriteToggleButton,
  ShareLinkButton,
} from "./PlaceActions";
import { FavoritePlacesStrip } from "./FavoritePlacesStrip";
import { useFavorites } from "@/lib/location/use-favorites";
import { useFavoritesWeather } from "@/lib/location/use-favorites-weather";
import type { FavoritePlace } from "@/lib/location/favorites";
import { MobileTopBar } from "./layout/MobileTopBar";
import {
  WeatherBottomSheet,
  type BottomSheetSnap,
} from "./layout/WeatherBottomSheet";
import { WeatherDetailsContent } from "./layout/WeatherDetailsContent";
import { WeatherPeekBar, WeatherPeekStatusBar } from "./layout/WeatherPeekBar";
import { WeatherSidePanel } from "./layout/WeatherSidePanel";
import { RainRadarLazy } from "./radar/RainRadarLazy";

const NL_MAP_LAT = 52.2;
const NL_MAP_LON = 5.3;
const AMSTERDAM_FALLBACK: ChosenLocation = {
  name: "Amsterdam",
  latitude: 52.3702,
  longitude: 4.8952,
};
const DEFAULT_CHROME_BOTTOM_PX = 112;
const isValidRegionScope = (value: string) => value === "nl" || value === "eu";

type WeatherFetchError = {
  code: import("@/lib/weather/types").WeatherErrorCode | "offline";
  message: string;
};

export function WeatherApp() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlRegion = searchParams.get("regio")
    ? parseRegionParam(searchParams.get("regio"))
    : null;
  const [storedRegion, setStoredRegion] = usePersistentString(
    REGION_STORAGE_KEY,
    "nl",
    isValidRegionScope,
  );
  const region: RegionScope =
    urlRegion ?? (storedRegion === "eu" ? "eu" : "nl");
  const regionRef = useRef<RegionScope>(region);
  regionRef.current = region;
  const [euCities, setEuCities] = useState<EuCityWeather[]>([]);
  const [location, setLocation] = useState<ChosenLocation | null>(null);
  // Radar time from a shared link («t»), applied once by the radar; afterwards
  // the radar reports the time it shows so the URL always matches the view.
  const [initialSharedTime] = useState(() =>
    parseSharedTimeFromSearchParams(searchParams),
  );
  const sharedTimeRef = useRef<string | null>(initialSharedTime);
  // The shared radar moment currently on screen (null = the "nu" frame): the
  // chip is shown and the detail panel must not claim «Nu» while set.
  const [sharedMoment, setSharedMoment] = useState<string | null>(null);
  // A shared time that is valid but no longer in the radar window: the radar
  // falls back to "now" and a short explanation is shown.
  const [sharedTimeExpired, setSharedTimeExpired] = useState(false);
  const locationRef = useRef<ChosenLocation | null>(null);
  // Fixed overlay toast (never inside the search stack, so the compact bar
  // height cannot change); hidden again after 3 s.
  const [shareStatus, setShareStatus] = useState<{
    message: string;
    withCheckmark: boolean;
  } | null>(null);
  const {
    favorites,
    toggle: toggleFavorite,
    remove: removeFavorite,
    touch: touchFavorite,
  } = useFavorites();
  const [forecast, setForecast] = useState<WeatherForecastResponse | null>(
    null,
  );
  const favoritesWeather = useFavoritesWeather(favorites, location, forecast);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<WeatherFetchError | null>(null);
  const [stale, setStale] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [stationData, setStationData] =
    useState<StationObservationResponse | null>(null);
  const [stationNotice, setStationNotice] = useState<string | null>(null);
  const [warningsStatus, setWarningsStatus] = useState<WarningsStatus | null>(null);
  const [warnings, setWarnings] = useState<WarningView[]>([]);
  const [selectedStation, setSelectedStation] = useState<MapStation | null>(null);
  // The map's /api/stations list (same source as the station markers).
  const [stationsList, setStationsList] = useState<StationsResponse | null>(null);
  const stationsRetrievedAt = stationsList?.source.retrievedAt ?? null;
  const [initialized, setInitialized] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [sheetSnap, setSheetSnap] = useState<BottomSheetSnap>("peek");
  const [layoutEpoch, setLayoutEpoch] = useState(0);
  const [chromeBottomPx, setChromeBottomPx] = useState(DEFAULT_CHROME_BOTTOM_PX);
  const [radarChromePx, setRadarChromePx] = useState(96);

  const forecastRef = useRef<WeatherForecastResponse | null>(null);
  const locationSearchRef = useRef<HTMLInputElement>(null);
  const searchStackRef = useRef<HTMLDivElement>(null);
  const [headerBottomPx, setHeaderBottomPx] = useState(68);

  const layoutReady = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const isDesktopLayout = useMediaQuery("(min-width: 1024px)");
  // Mobile: the search panel folds into a one-line bar (default) once a
  // place is chosen; the choice is remembered.
  const [topPanelCollapsedPref, setTopPanelCollapsedPref] = usePersistentFlag(
    TOP_PANEL_COLLAPSED_KEY,
    true,
  );

  const bumpLayout = useCallback(() => {
    setLayoutEpoch((value) => value + 1);
  }, []);

  const topPanelCollapsed = !isDesktopLayout && topPanelCollapsedPref;
  /** Opened via the search icon: fold back once a new place is chosen. */
  const reopenedForSearchRef = useRef(false);
  const expandTopPanel = useCallback(
    (focusSearch: boolean) => {
      reopenedForSearchRef.current = focusSearch;
      setTopPanelCollapsedPref(false);
      window.requestAnimationFrame(() => {
        bumpLayout();
        if (focusSearch) {
          locationSearchRef.current?.focus();
          locationSearchRef.current?.select();
        }
      });
    },
    [bumpLayout, setTopPanelCollapsedPref],
  );

  useEffect(() => {
    if (location && reopenedForSearchRef.current) {
      reopenedForSearchRef.current = false;
      setTopPanelCollapsedPref(true);
      window.requestAnimationFrame(() => bumpLayout());
    }
  }, [location, bumpLayout, setTopPanelCollapsedPref]);

  useEffect(() => {
    const measureHeaderBottom = () => {
      const stack = searchStackRef.current;
      if (!stack) {
        return;
      }
      const { bottom } = stack.getBoundingClientRect();
      setHeaderBottomPx(bottom);
    };
    measureHeaderBottom();
    const observer = new ResizeObserver(() => measureHeaderBottom());
    if (searchStackRef.current) {
      observer.observe(searchStackRef.current);
    }
    window.addEventListener("resize", measureHeaderBottom);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measureHeaderBottom);
    };
  }, [layoutEpoch, sheetSnap, panelOpen, geoError, isDesktopLayout, error, favorites.length, topPanelCollapsed]);

  const mapFitPadding = useMemo(() => {
    if (typeof window === "undefined") {
      return mapFitPaddingForLayout({
        isDesktop: true,
        panelOpen: true,
        chromeBottomPx,
        viewportWidth: 1280,
      });
    }
    return mapFitPaddingForLayout({
      isDesktop: isDesktopLayout,
      panelOpen,
      chromeBottomPx,
      viewportWidth: window.innerWidth,
      radarChromePx,
      headerBottomPx,
    });
  }, [isDesktopLayout, panelOpen, chromeBottomPx, radarChromePx, headerBottomPx]);

  useEffect(() => {
    if (!layoutReady) {
      return;
    }
    const id = window.requestAnimationFrame(() => bumpLayout());
    return () => window.cancelAnimationFrame(id);
  }, [layoutReady, isDesktopLayout, panelOpen, chromeBottomPx, mapFitPadding, bumpLayout]);

  useEffect(() => {
    forecastRef.current = forecast;
  }, [forecast]);

  const applyLocation = useCallback(
    (next: ChosenLocation, nextRegion?: RegionScope) => {
      const activeRegion = nextRegion ?? regionRef.current;
      setLocation(next);
      locationRef.current = next;
      writeSavedLocation(next);
      const params = buildLocationSearchParams(
        next,
        sharedTimeRef.current,
        activeRegion,
      );
      router.replace(`/?${params.toString()}`, { scroll: false });
    },
    [router],
  );

  const handleRadarTimeChange = useCallback((time: string | null) => {
    if (sharedTimeRef.current === time) {
      return;
    }
    sharedTimeRef.current = time;
    const current = locationRef.current;
    if (!current) {
      return;
    }
    const params = buildLocationSearchParams(current, time, regionRef.current);
    window.history.replaceState(null, "", `/?${params.toString()}`);
  }, []);

  useEffect(() => {
    if (!shareStatus) {
      return;
    }
    const id = window.setTimeout(() => setShareStatus(null), 3000);
    return () => window.clearTimeout(id);
  }, [shareStatus]);

  const handleShare = useCallback(async () => {
    const current = locationRef.current;
    if (!current) {
      return;
    }
    const url = buildShareUrl(
      window.location.origin,
      current,
      sharedTimeRef.current,
      regionRef.current,
    );
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `Weer in ${current.name}`, url });
        return;
      } catch (shareError) {
        if (shareError instanceof DOMException && shareError.name === "AbortError") {
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareStatus({ message: "Link gekopieerd", withCheckmark: true });
    } catch {
      setShareStatus({
        message: "Kopiëren lukte niet. Kopieer de link uit de adresbalk.",
        withCheckmark: false,
      });
    }
  }, []);

  const handleToggleFavorite = useCallback(() => {
    const current = locationRef.current;
    if (!current) {
      return;
    }
    const result = toggleFavorite(current);
    setShareStatus({
      message:
        result === "added"
          ? `${current.name} bewaard als favoriet`
          : result === "removed"
            ? `${current.name} verwijderd uit favorieten`
            : "Je kunt maximaal 20 favorieten bewaren",
      withCheckmark: false,
    });
  }, [toggleFavorite]);

  const fetchWeather = useCallback(async (loc: ChosenLocation) => {
    setLoading(true);
    setError(null);

    const hadData = forecastRef.current !== null;

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError({
        code: "offline",
        message: resolveWeatherErrorMessage("offline"),
      });
      if (hadData) {
        setStale(true);
      }
      setLoading(false);
      return;
    }

    try {
      const params = new URLSearchParams({
        lat: quantizeCoordForCache(loc.latitude),
        lon: quantizeCoordForCache(loc.longitude),
      });
      if (regionRef.current === "eu" || !isInModelDomain(loc.latitude, loc.longitude)) {
        params.set("region", "eu");
      }
      const response = await fetch(`/api/weather?${params}`);
      const body = (await response.json()) as
        | WeatherForecastResponse
        | WeatherErrorBody;

      if (!response.ok) {
        const code =
          "error" in body ? body.error.code : ("upstream_error" as const);
        setError({
          code,
          message: resolveWeatherErrorMessage(code),
        });
        if (hadData) {
          setStale(true);
        }
        setLoading(false);
        return;
      }

      setForecast(body as WeatherForecastResponse);
      setStale(false);
    } catch {
      setError({
        code: "upstream_error",
        message: resolveWeatherErrorMessage("upstream_error"),
      });
      if (hadData) {
        setStale(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchStation = useCallback(async (loc: ChosenLocation) => {
    setStationNotice(null);

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setStationData(null);
      setStationNotice(
        "Meetgegevens van het dichtstbijzijnde KNMI-station zijn nu niet beschikbaar.",
      );
      return;
    }

    try {
      const params = new URLSearchParams({
        lat: quantizeCoordForCache(loc.latitude),
        lon: quantizeCoordForCache(loc.longitude),
      });
      const response = await fetch(`/api/station?${params}`);
      const body = (await response.json()) as
        | StationObservationResponse
        | { error?: { code?: string } };

      if (!response.ok) {
        setStationData(null);
        setStationNotice(
          "Meetgegevens van het dichtstbijzijnde KNMI-station zijn nu niet beschikbaar.",
        );
        return;
      }

      setStationData(body as StationObservationResponse);
      setStationNotice(null);
    } catch {
      setStationData(null);
      setStationNotice(
        "Meetgegevens van het dichtstbijzijnde KNMI-station konden niet worden geladen.",
      );
    }
  }, []);

  const fetchWarnings = useCallback(async () => {
    try {
      const response = await fetch("/api/warnings");
      const body = (await response.json()) as WarningsResponse;
      if (!response.ok) {
        setWarningsStatus("unavailable");
        setWarnings([]);
        return;
      }
      setWarningsStatus(body.status);
      setWarnings(body.warnings);
    } catch {
      setWarningsStatus("unavailable");
      setWarnings([]);
    }
  }, []);

  useEffect(() => {
    void fetchWarnings();
    const id = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void fetchWarnings();
    }, 15 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [fetchWarnings]);

  useEffect(() => {
    const onOnline = () => {
      if (location && error?.code === "offline") {
        void fetchWeather(location);
      }
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [location, error?.code, fetchWeather]);

  // Load pan-European featured city temperatures once when switching to Europa mode.
  useEffect(() => {
    if (region !== "eu") {
      return;
    }
    let cancelled = false;
    const loadEuCities = async () => {
      try {
        const res = await fetch("/api/eu/cities");
        if (!res.ok || cancelled) return;
        const body = (await res.json()) as EuCitiesResponse;
        if (!cancelled && Array.isArray(body.cities) && body.cities.length > 0) {
          setEuCities(body.cities);
        }
      } catch {
        // Keep previous chips on transient failure.
      }
    };
    void loadEuCities();
    const id = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void loadEuCities();
    }, 10 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [region]);

  useEffect(() => {
    if (initialized) {
      return;
    }
    const fromUrl = parseLocationFromSearchParams(searchParams);
    const fromStorage = readSavedLocation();
    const initial = fromUrl ?? fromStorage;
    if (initial) {
      const initialRegion: RegionScope =
        urlRegion ??
        (!isInModelDomain(initial.latitude, initial.longitude)
          ? "eu"
          : storedRegion === "eu"
            ? "eu"
            : "nl");
      if (initialRegion !== storedRegion) {
        setStoredRegion(initialRegion);
      }
      regionRef.current = initialRegion;
      applyLocation(initial, initialRegion);
    }
    setInitialized(true);
  }, [initialized, searchParams, applyLocation, urlRegion, storedRegion, setStoredRegion]);

  useEffect(() => {
    if (!location) {
      return;
    }
    void fetchWeather(location);
    if (isInModelDomain(location.latitude, location.longitude)) {
      void fetchStation(location);
    } else {
      setStationData(null);
      setStationNotice(null);
    }
  }, [location, region, fetchWeather, fetchStation]);

  const handleSelect = (next: {
    name: string;
    latitude: number;
    longitude: number;
  }) => {
    setGeoError(null);
    // A new location resets the manually chosen station.
    setSelectedStation(null);
    const sameCoords =
      location &&
      location.latitude === next.latitude &&
      location.longitude === next.longitude;
    if (!sameCoords) {
      setForecast(null);
      setStale(false);
      setStationData(null);
      setStationNotice(null);
    }
    applyLocation({
      name: next.name,
      latitude: next.latitude,
      longitude: next.longitude,
    });
  };

  const handleSelectFavorite = (place: FavoritePlace) => {
    // Most recently used favourite goes to the top of the list.
    touchFavorite(place);
    handleSelect({
      name: place.name,
      latitude: place.latitude,
      longitude: place.longitude,
    });
  };

  const handleRegionChange = useCallback(
    (nextRegion: RegionScope) => {
      if (nextRegion === regionRef.current) {
        return;
      }
      setStoredRegion(nextRegion);
      regionRef.current = nextRegion;
      setGeoError(null);
      setSelectedStation(null);
      const current = locationRef.current;
      if (nextRegion === "nl") {
        // Switching back to NL from a European city smoothly restores Amsterdam.
        const target =
          current && isInModelDomain(current.latitude, current.longitude)
            ? current
            : AMSTERDAM_FALLBACK;
        if (!current || target !== current) {
          setForecast(null);
          setStale(false);
          setStationData(null);
          setStationNotice(null);
        }
        applyLocation(target, "nl");
      } else {
        if (current) {
          const params = buildLocationSearchParams(current, sharedTimeRef.current, "eu");
          router.replace(`/?${params.toString()}`, { scroll: false });
        } else {
          router.replace("/?regio=eu", { scroll: false });
        }
      }
    },
    [applyLocation, router, setStoredRegion],
  );

  const handleSelectEuCity = useCallback(
    (city: EuCityWeather) => {
      handleSelect({
        name: city.name,
        latitude: city.latitude,
        longitude: city.longitude,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [location, applyLocation],
  );

  const handleGeoResult = (
    result:
      | { ok: true; name: string; latitude: number; longitude: number }
      | { ok: false },
  ) => {
    if (result.ok) {
      handleSelect(result);
    }
  };

  const showInitialLoadOverlay = Boolean(location && loading && forecast);

  const mapLatitude = location?.latitude ?? NL_MAP_LAT;
  const mapLongitude = location?.longitude ?? NL_MAP_LON;
  const mapPlaceName = location?.name ?? "";

  // When a station was picked on the map, the "Gemeten" card shows that
  // station instead of the nearest one.
  // Nearest measurement: the per-location route or the map's station list,
  // whichever is newer, so the panel agrees with the markers.
  const nearestStationData = useMemo(() => {
    const nearest =
      location && stationsList
        ? nearestMeasuringStation(stationsList.stations, location.latitude, location.longitude)
        : null;
    const fromStations =
      nearest && stationsList
        ? stationToResponse(nearest, location, stationsList.source.retrievedAt)
        : null;
    return freshestMeasurement(stationData, fromStations);
  }, [location, stationsList, stationData]);

  const displayedStationData = useMemo(() => {
    if (!selectedStation) {
      return nearestStationData;
    }
    return stationToResponse(
      selectedStation,
      location,
      stationsRetrievedAt ?? new Date().toISOString(),
    );
  }, [selectedStation, nearestStationData, location, stationsRetrievedAt]);

  const isNlLocation = location
    ? isInModelDomain(location.latitude, location.longitude)
    : true;

  const weatherDetailsProps = {
    location,
    forecast,
    loading,
    error,
    stale,
    stationData: isNlLocation ? displayedStationData : null,
    stationNotice:
      region === "eu" && !isNlLocation
        ? null
        : nearestStationData
          ? null
          : stationNotice,
    selectedStation: isNlLocation ? selectedStation : null,
    nearestStationId: isNlLocation ? (nearestStationData?.station.id ?? null) : null,
    onClearSelectedStation: () => setSelectedStation(null),
    showInitialLoadOverlay,
    onRetryWeather:
      location && error && weatherErrorAllowsRetry(error.code)
        ? () => void fetchWeather(location)
        : undefined,
    onDomainSearchFocus: () => {
      if (isDesktopLayout) {
        locationSearchRef.current?.focus();
        return;
      }
      // Mobiel is het zoekveld na een keuze ingeklapt (compacte balk);
      // klap het paneel eerst open, dat focust het veld daarna zelf.
      // Klap ook de sheet in naar peek: uitgeklapt ligt hij over de
      // zoeksuggesties heen en zijn die niet aan te tikken.
      setSheetSnap("peek");
      expandTopPanel(true);
    },
    warningsStatus: region === "nl" ? warningsStatus : null,
    warnings: region === "nl" ? warnings : [],
    sharedMoment,
    region,
  } as const;

  const regionSwitcher = (
    <div
      className="region-switcher"
      role="tablist"
      aria-label="Kaartregio"
      data-testid="region-switcher"
    >
      <button
        type="button"
        role="tab"
        aria-selected={region === "nl"}
        className={`region-switcher__btn focus-ring ${region === "nl" ? "region-switcher__btn--active" : ""}`}
        onClick={() => handleRegionChange("nl")}
        data-testid="region-nl"
      >
        NL
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={region === "eu"}
        aria-label="Europa"
        className={`region-switcher__btn focus-ring ${region === "eu" ? "region-switcher__btn--active" : ""}`}
        onClick={() => handleRegionChange("eu")}
        data-testid="region-eu"
      >
        <span className="hidden sm:inline">Europa</span>
        <span className="sm:hidden">EU</span>
      </button>
    </div>
  );

  return (
    <div
      className={`map-first-app ${panelOpen ? "map-first-app--panel-open" : ""}`}
      style={
        {
          "--weather-chrome-bottom": `${chromeBottomPx}px`,
          "--map-header-bottom": `${headerBottomPx}px`,
          // Gemeten hoogte van de radarbalk (ResizeObserver in
          // RainRadarSection): de mobiele model-zoomhint positioneert
          // zichzelf hierboven, zodat een hoger uitgeklapt paneel de hint
          // meeschuift in plaats van eronder te verdwijnen.
          "--radar-chrome-height": `${radarChromePx}px`,
        } as CSSProperties
      }
      data-sheet-snap={sheetSnap}
      data-testid="weather-app"
    >
      <div className="map-first-main" data-testid="map-first-main">
        <div className="map-first-chrome-layer" data-testid="map-first-chrome-layer">
          <div
            ref={searchStackRef}
            id="map-search-overlay"
            className={`map-first-search-stack ${topPanelCollapsed && location ? "map-first-search-stack--collapsed" : ""}`}
            data-testid="map-search-overlay"
          >
            {isDesktopLayout ? (
              <>
                <div className="map-first-command-head">
                  <p className="map-first-brand">
                    <span className="map-first-brand__mark" aria-hidden>
                      {region === "eu" ? "EU" : "K"}
                    </span>
                    <span className="min-w-0">
                      <span className="map-first-brand__title">
                        {region === "eu" ? "EuroWeer" : "KNMI Weer"}
                      </span>
                      <span className="map-first-brand__subtitle">
                        {region === "eu" ? "Europa · Multi-model" : "Nederland · HARMONIE"}
                      </span>
                    </span>
                  </p>
                  <div className="map-first-command-head__actions">
                    {regionSwitcher}
                    {layoutReady ? (
                      <button
                        type="button"
                        className="map-first-panel-toggle focus-ring inline-flex"
                        onClick={() => {
                          setPanelOpen((open) => !open);
                          window.requestAnimationFrame(() => bumpLayout());
                        }}
                        aria-expanded={panelOpen}
                        aria-controls="weather-side-panel"
                        data-testid="weather-panel-toggle"
                      >
                        {panelOpen ? "Verberg" : "Weer"}
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="map-first-search-row map-first-search-row--desktop">
                  <LocationSearch
                    onSelect={handleSelect}
                    disabled={loading}
                    selectedPlaceName={location?.name ?? null}
                    inputRef={locationSearchRef}
                    favorites={favorites}
                    onSelectFavorite={handleSelectFavorite}
                    onRemoveFavorite={removeFavorite}
                    onUndoRemoveFavorite={touchFavorite}
                    region={region}
                  />
                  <GeolocationButton
                    disabled={loading}
                    onError={setGeoError}
                    onResult={handleGeoResult}
                    variant="icon"
                    region={region}
                  />
                  <FavoriteToggleButton
                    location={location}
                    favorites={favorites}
                    onToggle={handleToggleFavorite}
                    variant="icon"
                  />
                  <ShareLinkButton
                    disabled={!location}
                    onShare={() => void handleShare()}
                    variant="icon"
                  />
                </div>
                <FavoritePlacesStrip
                  favorites={favorites}
                  activeLocation={location}
                  weatherByKey={favoritesWeather}
                  onSelectFavorite={handleSelectFavorite}
                  onSaveCurrent={handleToggleFavorite}
                />
                <GeolocationAlert message={geoError} />
              </>
            ) : (
              <>
                <MobileTopBar
                  location={location}
                  region={region}
                  loading={loading}
                  searching={!topPanelCollapsed}
                  favorites={favorites}
                  inputRef={locationSearchRef}
                  onOpenSearch={() => expandTopPanel(true)}
                  onCloseSearch={() => {
                    setTopPanelCollapsedPref(true);
                    window.requestAnimationFrame(() => bumpLayout());
                  }}
                  onSelectLocation={handleSelect}
                  onSelectFavorite={handleSelectFavorite}
                  onRemoveFavorite={removeFavorite}
                  onUndoRemoveFavorite={touchFavorite}
                  onRegionChange={handleRegionChange}
                  onToggleFavorite={handleToggleFavorite}
                  onShare={() => void handleShare()}
                  onGeoResult={handleGeoResult}
                  onGeoError={setGeoError}
                />
                {topPanelCollapsed && location ? (
                  <FavoritePlacesStrip
                    favorites={favorites}
                    activeLocation={location}
                    weatherByKey={favoritesWeather}
                    onSelectFavorite={handleSelectFavorite}
                    onSaveCurrent={handleToggleFavorite}
                  />
                ) : null}
                <GeolocationAlert message={geoError} />
              </>
            )}
            {sharedTimeExpired ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)]/80 py-1 pl-3 pr-1 text-sm text-[var(--muted)]"
                data-testid="shared-time-expired"
              >
                <p className="min-w-0 flex-1">
                  Dit tijdstip valt niet meer in het radarvenster. Je ziet nu het
                  actuele beeld.
                </p>
                <button
                  type="button"
                  className="focus-ring inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-[var(--muted)]"
                  onClick={() => setSharedTimeExpired(false)}
                  aria-label="Melding sluiten"
                  data-testid="shared-time-expired-close"
                >
                  <IconClose />
                </button>
              </div>
            ) : null}
            <div
              id="map-first-notices-root"
              className="map-first-notices-root"
              data-testid="map-first-notices-root"
            />
          </div>
        </div>

        <RainRadarLazy
          latitude={mapLatitude}
          longitude={mapLongitude}
          placeName={mapPlaceName}
          mapFirst
          layoutEpoch={layoutEpoch}
          fitPadding={mapFitPadding}
          hideMapChrome={!isDesktopLayout && sheetSnap === "expanded"}
          onStationSelect={setSelectedStation}
          selectedStationId={selectedStation?.id ?? null}
          onStationsLoaded={setStationsList}
          warnings={warnings}
          initialTime={initialSharedTime}
          onTimeChange={handleRadarTimeChange}
          onSharedTimeExpired={() => setSharedTimeExpired(true)}
          onSharedViewChange={setSharedMoment}
          region={region}
          euCities={euCities}
          onEuCitySelect={handleSelectEuCity}
          onRadarChromeHeightChange={setRadarChromePx}
        />
      </div>

      {layoutReady && isDesktopLayout ? (
        <WeatherSidePanel
          open={panelOpen}
          showToggle={false}
          onOpenChange={(open) => {
            setPanelOpen(open);
            window.requestAnimationFrame(() => bumpLayout());
          }}
          onLayoutSettled={bumpLayout}
        >
          <WeatherDetailsContent
            {...weatherDetailsProps}
            forecastLayout="panel"
          />
        </WeatherSidePanel>
      ) : null}

      {layoutReady && !isDesktopLayout ? (
        <WeatherBottomSheet
          snap={sheetSnap}
          onSnapChange={(next) => {
            setSheetSnap(next);
            window.requestAnimationFrame(() => bumpLayout());
          }}
          onLayoutSettled={bumpLayout}
          onVisibleHeightChange={setChromeBottomPx}
          placeName={location?.name ?? null}
          peek={
            location && forecast ? (
              <WeatherPeekBar
                placeName={location.name}
                forecast={forecast}
                warningColor={highestWarningColor(warnings)}
                onExpand={() => {
                  setSheetSnap("expanded");
                  window.requestAnimationFrame(() => bumpLayout());
                }}
              />
            ) : (
              <WeatherPeekStatusBar
                placeName={location?.name ?? null}
                statusLabel={
                  location
                    ? error
                      ? "Verwachting niet beschikbaar"
                      : "Laden…"
                    : "Zoek een plaats of gebruik je locatie om het actuele weer te zien."
                }
                onExpand={() => {
                  setSheetSnap("expanded");
                  window.requestAnimationFrame(() => bumpLayout());
                }}
              />
            )
          }
        >
          <WeatherDetailsContent
            {...weatherDetailsProps}
            forecastLayout="panel"
          />
        </WeatherBottomSheet>
      ) : null}

      {shareStatus
        ? createPortal(
            <Toast
              message={shareStatus.message}
              withCheckmark={shareStatus.withCheckmark}
              testId="share-status"
            />,
            document.body,
          )
        : null}
    </div>
  );
}
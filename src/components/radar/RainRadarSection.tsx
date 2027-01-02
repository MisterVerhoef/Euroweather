"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  canAutoStart,
  decidePlaybackTick,
  initialPlaybackSession,
  loadedIndicesForTimes,
  PLAYBACK_FETCH_CONCURRENCY,
  playbackOrder,
  playbackSessionReducer,
  type PlaybackSessionAction,
} from "@/lib/radar/progressive-playback";
import { resolveRadarErrorMessage } from "@/lib/radar/errors-client";
import type { RadarErrorCode } from "@/lib/radar/errors";
import { RADAR_FRAME_URL_VERSION } from "@/lib/radar/frame-data-cache";
import { radarBlobHasPrecipitation } from "@/lib/radar/frame-precipitation";
import type { MapFitPadding } from "@/lib/radar/map-fit-padding";
import {
  buildRadarTimeline,
  findSharedTimeIndex,
  nowIndexOf,
  parseForecastTimesPayload,
  type RadarForecastTimeline,
  type RadarTimelineEntry,
} from "@/lib/radar/timeline";
import type { RadarTimesPayload } from "@/lib/radar/wms";
import { formatSharedTime } from "@/lib/location/persist";
import { RADAR_BAR_COLLAPSED_KEY } from "@/lib/ui-prefs";
import { useCachedLayer } from "@/lib/use-cached-layer";
import { useMediaQuery } from "@/lib/use-media-query";
import { usePersistentFlag, usePersistentString } from "@/lib/use-persistent-flag";
import { stationsObservationIsStale } from "@/lib/station/map-stations";
import type { MapStation, StationsResponse } from "@/lib/station/types";

import {
  DEFAULT_ATMOSPHERE_LEVEL_ID,
  atmosphereLevelById,
} from "@/lib/atmosphere/constants";
import {
  atmosphereHourIndex,
  atmosphereSamplesAt,
  parseAtmosphereResponse,
} from "@/lib/atmosphere/samples";
import type { AtmosphereSample } from "@/lib/atmosphere/types";
import {
  DEFAULT_CLOUD_BAND_ID,
  cloudBandById,
} from "@/lib/clouds/constants";
import {
  cloudsHourIndex,
  cloudSamplesAt,
  parseCloudsResponse,
} from "@/lib/clouds/samples";
import type { CloudSample } from "@/lib/clouds/types";
import type { WarningView } from "@/lib/warnings/types";
import { MODEL_GRID_ZOOM_HINT } from "@/lib/model-grid/constants";
import {
  modelGridHourIndex,
  modelGridSummary,
  modelGridValuesAt,
  parseModelGridResponse,
} from "@/lib/model-grid/grid";
import type { ModelGridValue } from "@/lib/model-grid/types";
import {
  selectEuRadarFrameIndex,
  type EuRadarFrame,
  type EuRadarTimesResponse,
} from "@/lib/radar/rainviewer";
import type { RegionScope } from "@/lib/region/constants";
import type { EuCityWeather } from "@/lib/region/eu-cities";
import { withModelConditions } from "@/lib/station/station-conditions";

import { AppAlert } from "../AppAlert";
import { IconLayers } from "../icons/ChromeIcons";
import { StationDataNotice } from "../StationDataNotice";
import { AtmosphereToggle, type AtmosphereLayerStatus } from "./AtmosphereToggle";
import { CloudsToggle, type CloudsLayerStatus } from "./CloudsToggle";
import { ModelLayerToggle, type ModelLayerStatus } from "./ModelLayerToggle";
import { RainRadarControls } from "./RainRadarControls";
import { RainRadarLegend } from "./RainRadarLegend";
import { SharedTimeChip } from "./SharedTimeChip";

const RainRadarMap = dynamic(
  () => import("./RainRadarMap").then((mod) => mod.RainRadarMap),
  { ssr: false },
);

type RainRadarSectionProps = {
  latitude: number;
  longitude: number;
  placeName: string;
  mapFirst?: boolean;
  layoutEpoch?: number;
  fitPadding?: MapFitPadding;
  hideMapChrome?: boolean;
  /** Called when a station marker on the map is clicked/activated. */
  onStationSelect?: (station: MapStation | null) => void;
  /** Currently selected station id (highlighted on the map). */
  selectedStationId?: string | null;
  /** Called with source.retrievedAt after each successful /api/stations fetch. */
  onStationsLoaded?: (data: StationsResponse) => void;
  warnings?: WarningView[];
  /** Radar time from a shared link (ISO, UTC); applied once when it is on the timeline. */
  initialTime?: string | null;
  /** Reports the shown radar time (null = "now"), so the URL can be shared. */
  onTimeChange?: (time: string | null) => void;
  /** Called when a shared time is valid but no longer on the radar timeline. */
  onSharedTimeExpired?: () => void;
  /** The shared moment currently being viewed (null = not in a shared-link session). */
  onSharedViewChange?: (time: string | null) => void;
  /** Active map scope: Netherlands ("nl") or pan-European ("eu"). */
  region?: RegionScope;
  /** Current European city temperatures for pan-European overview. */
  euCities?: EuCityWeather[];
  /** Called when a European city chip is clicked on the map. */
  onEuCitySelect?: (city: EuCityWeather) => void;
  /** Reports rendered height of the mobile radar overlay so map framing keeps pins clear. */
  onRadarChromeHeightChange?: (heightPx: number) => void;
};

type RadarLoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: RadarTimesPayload }
  | { status: "error"; code: RadarErrorCode; message: string };

type PrecipitationWindowState = "unknown" | "empty" | "has_precip";

type ForecastLoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: RadarForecastTimeline }
  | { status: "unavailable" };

/** Client-side frame cache so replaying the loop does not refetch (anon quota). */
const FRAME_CACHE_MAX_ENTRIES = 60;

/** Stations are refreshed at most every 10 minutes, only while visible. */
const STATIONS_REFRESH_MS = 10 * 60 * 1000;

/** Delay before re-asking when the server returned an old cache entry. */
const STATIONS_STALE_RETRY_MS = 5000;

/** Stable empty list so the map effect does not re-run on every render. */
const NO_STATIONS: MapStation[] = [];
const NO_MODEL_VALUES: ModelGridValue[] = [];
const NO_ATMOSPHERE_SAMPLES: AtmosphereSample[] = [];
const NO_CLOUD_SAMPLES: CloudSample[] = [];
const NO_EU_RADAR_FRAMES: EuRadarFrame[] = [];

/** The model layer is off by default; the choice is remembered locally ("on"/"off"). */
const MODEL_LAYER_STORAGE_KEY = "knmi-weer:model-layer";
/** Refetch the (server-cached) model grid at most every 30 minutes while on. */
const MODEL_GRID_REFRESH_MS = 30 * 60 * 1000;
/** Re-pick the model hour every minute (no request involved). */
const MODEL_HOUR_TICK_MS = 60 * 1000;

const isValidAtmosphereLevel = (value: string) => Boolean(atmosphereLevelById(value));
const isValidCloudBand = (value: string) => Boolean(cloudBandById(value));
const isValidModelLayerFlag = (value: string) => value === "on" || value === "off";

/** Check for newer radar times at most this often. */
const TIMES_REFRESH_INTERVAL_MS = 120_000;
const FRAME_RECOVERY_THROTTLE_MS = 30_000;

/** Old blob: URLs are revoked only after this delay (MapLibre may still load them). */
const BLOB_REVOKE_DELAY_MS = 30_000;

/** Times fetch must always leave the loading state, even if the request hangs. */
const TIMES_FETCH_TIMEOUT_MS = 20_000;

type EnsureFrameResult =
  | { ok: true; blob: Blob; staleRateLimited: boolean }
  | { ok: false; code: RadarErrorCode };

function buildFrameUrl(entry: RadarTimelineEntry): string {
  // `v` skips frames cached by browsers/CDN before the data-cache fix.
  const params = new URLSearchParams({ time: entry.time, v: RADAR_FRAME_URL_VERSION });
  if (entry.phase === "forecast" && entry.reference) {
    params.set("reference", entry.reference);
    return `/api/radar/forecast/frame?${params.toString()}`;
  }
  return `/api/radar/frame?${params.toString()}`;
}

export function RainRadarSection({
  latitude,
  longitude,
  placeName,
  mapFirst = false,
  layoutEpoch,
  fitPadding,
  hideMapChrome,
  onStationSelect,
  selectedStationId,
  onStationsLoaded,
  warnings = [],
  initialTime = null,
  onTimeChange,
  onSharedTimeExpired,
  onSharedViewChange,
  region = "nl",
  euCities,
  onEuCitySelect,
  onRadarChromeHeightChange,
}: RainRadarSectionProps) {
  const radarChromeRef = useRef<HTMLDivElement>(null);
  const [euRadar, setEuRadar] = useState<EuRadarTimesResponse | null>(null);
  const [pendingSharedTime, setPendingSharedTime] = useState<string | null>(initialTime);
  const [playbackSession, dispatchPlayback] = useReducer(
    playbackSessionReducer,
    initialPlaybackSession,
  );
  const sharedViewActive = playbackSession.sharedView;
  const playing = playbackSession.playing;
  const onTimeChangeRef = useRef(onTimeChange);
  const onSharedTimeExpiredRef = useRef(onSharedTimeExpired);
  const onSharedViewChangeRef = useRef(onSharedViewChange);
  const [loadState, setLoadState] = useState<RadarLoadState>({ status: "idle" });
  const [index, setIndex] = useState(0);
  const [frameUrl, setFrameUrl] = useState<string | null>(null);
  const [frameLoadError, setFrameLoadError] = useState<string | null>(null);
  const [frameLoadErrorCode, setFrameLoadErrorCode] =
    useState<RadarErrorCode | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [precipState, setPrecipState] = useState<PrecipitationWindowState>("unknown");
  const [frameHasPrecipitation, setFrameHasPrecipitation] = useState(false);
  const [forecastState, setForecastState] = useState<ForecastLoadState>({
    status: "idle",
  });
  const [noticesHost, setNoticesHost] = useState<HTMLElement | null>(null);
  const [stationsData, setStationsData] = useState<StationsResponse | null>(null);
  const [modelLayerPref, setModelLayerPref] = usePersistentString(
    MODEL_LAYER_STORAGE_KEY,
    "off",
    isValidModelLayerFlag,
  );
  const modelLayerOn = modelLayerPref === "on";
  const isDesktopLayout = useMediaQuery("(min-width: 1024px)");
  // Mobile: radar bar folds into a mini bar (default), remembered.
  const [radarBarCollapsedPref, setRadarBarCollapsedPref] = usePersistentFlag(
    RADAR_BAR_COLLAPSED_KEY,
    true,
  );
  const [modelNowMs, setModelNowMs] = useState(() => Date.now());
  const [modelZoomHidden, setModelZoomHidden] = useState(false);
  const [atmosphereOn, setAtmosphereOn] = usePersistentFlag("knmi-weer:atmosphere-on", false);
  const [atmosphereLevelId, setAtmosphereLevelId] = usePersistentString(
    "knmi-weer:atmosphere-level",
    DEFAULT_ATMOSPHERE_LEVEL_ID,
    isValidAtmosphereLevel,
  );
  const [cloudsOn, setCloudsOn] = usePersistentFlag("knmi-weer:clouds-on", false);
  const [cloudBandId, setCloudBandId] = usePersistentString(
    "knmi-weer:clouds-band",
    DEFAULT_CLOUD_BAND_ID,
    isValidCloudBand,
  );

  // Always loaded (one server-cached request per hour): supplies the weather
  // pictogram on station markers as well as the optional model temperature grid.
  const {
    data: modelGrid,
    failed: modelGridFailed,
    fetchNow: fetchModelGrid,
  } = useCachedLayer({
    endpoint: "/api/model-grid",
    parse: parseModelGridResponse,
    enabled: true,
    refreshMs: MODEL_GRID_REFRESH_MS,
    tickMs: MODEL_HOUR_TICK_MS,
    onTick: () => setModelNowMs(Date.now()),
    onLoaded: () => setModelNowMs(Date.now()),
  });
  const { data: atmosphere, failed: atmosphereFailed } = useCachedLayer({
    endpoint: "/api/atmosphere",
    parse: parseAtmosphereResponse,
    enabled: atmosphereOn,
    refreshMs: MODEL_GRID_REFRESH_MS,
  });
  const { data: clouds, failed: cloudsFailed } = useCachedLayer({
    endpoint: "/api/clouds",
    parse: parseCloudsResponse,
    enabled: cloudsOn,
    refreshMs: MODEL_GRID_REFRESH_MS,
  });

  const indexRef = useRef(0);
  const playingRef = useRef(false);
  const playbackSessionRef = useRef(playbackSession);
  const applyPlayback = useCallback((action: PlaybackSessionAction) => {
    const next = playbackSessionReducer(playbackSessionRef.current, action);
    playbackSessionRef.current = next;
    playingRef.current = next.playing;
    dispatchPlayback(action);
  }, []);
  const loadedOnceRef = useRef(false);
  /** Selected timeline time, so a times refresh keeps the selection by time. */
  const selectedTimeRef = useRef<string | null>(null);
  /** Start of the last times fetch attempt, so refresh-if-old throttles retries. */
  const timesFetchedAtMsRef = useRef(0);
  /** Last silent recovery after a rejected frame time (throttles retries). */
  const frameRecoveryAtMsRef = useRef(0);
  const fetchTimesRef = useRef<() => Promise<void>>(async () => {});
  const frameCacheRef = useRef(new Map<string, Blob>());
  /** Cached per-frame precipitation detection so replay loops never re-decode PNGs. */
  const framePrecipCacheRef = useRef(new Map<string, boolean>());
  /** One stable blob: URL per frame URL, so re-showing a frame never churns URLs. */
  const frameObjectUrlsRef = useRef(new Map<string, string>());
  const frameInFlightRef = useRef(new Map<string, Promise<EnsureFrameResult>>());
  const loadedFrameTimesRef = useRef(new Set<string>());
  const loadedNotifyTimerRef = useRef(0);
  const [loadedFrameTick, setLoadedFrameTick] = useState(0);
  const [initialIndex, setInitialIndex] = useState<number | null>(null);
  const onStationsLoadedRef = useRef(onStationsLoaded);
  const stationsFetchedAtMsRef = useRef(0);
  const staleRetryTimerRef = useRef(0);
  const fetchStationsRef = useRef<(allowStaleRetry?: boolean) => Promise<void>>(
    async () => {},
  );

  useEffect(() => {
    onStationsLoadedRef.current = onStationsLoaded;
  }, [onStationsLoaded]);

  /**
   * Fetch all KNMI stations once on mount and refresh every 10 minutes while
   * the tab is visible. Non-blocking: the radar never waits for this, and any
   * error or non-200 (e.g. 503 station_unavailable) is silent — no markers,
   * no error UI, and the last good data is kept.
   */
  const fetchStations = useCallback(async (allowStaleRetry = true) => {
    try {
      const response = await fetch("/api/stations");
      if (!response.ok) {
        return;
      }
      const body: unknown = await response.json().catch(() => null);
      if (
        !body ||
        typeof body !== "object" ||
        !Array.isArray((body as StationsResponse).stations)
      ) {
        return;
      }
      const data = body as StationsResponse;
      stationsFetchedAtMsRef.current = Date.now();
      setStationsData(data);
      onStationsLoadedRef.current?.(data);
      // After a long idle period the server cache serves its old entry once
      // while it revalidates in the background: ask again shortly (once).
      if (
        allowStaleRetry &&
        stationsObservationIsStale(data.source.observationTime, Date.now())
      ) {
        staleRetryTimerRef.current = window.setTimeout(() => {
          void fetchStationsRef.current(false);
        }, STATIONS_STALE_RETRY_MS);
      }
    } catch {
      // Silent: keep the last good data.
    }
  }, []);

  useEffect(() => {
    fetchStationsRef.current = fetchStations;
  }, [fetchStations]);

  useEffect(() => {
    void fetchStations();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchStations();
      }
    }, STATIONS_REFRESH_MS);
    const onVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - stationsFetchedAtMsRef.current > STATIONS_REFRESH_MS
      ) {
        void fetchStations();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(staleRetryTimerRef.current);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [fetchStations]);

  const times = useMemo(
    () => (loadState.status === "ready" ? loadState.data.times : []),
    [loadState],
  );
  const forecast = forecastState.status === "ready" ? forecastState.data : null;
  const timeline = useMemo(() => buildRadarTimeline(times, forecast), [times, forecast]);
  const nowIndex = nowIndexOf(timeline);
  const currentEntry = timeline[index] ?? null;
  const currentTime = currentEntry?.time ?? null;
  const loadedFrameTimes = useMemo(() => {
    void loadedFrameTick;
    return new Set(loadedFrameTimesRef.current);
  }, [loadedFrameTick]);
  const loadedIndices = useMemo(
    () => loadedIndicesForTimes(timeline.map((entry) => entry.time), loadedFrameTimes),
    [timeline, loadedFrameTimes],
  );

  const markFrameLoaded = useCallback((time: string) => {
    if (loadedFrameTimesRef.current.has(time)) {
      return;
    }
    loadedFrameTimesRef.current.add(time);
    if (loadedNotifyTimerRef.current) {
      return;
    }
    // Batch UI updates: prefetch would otherwise re-render once per frame.
    loadedNotifyTimerRef.current = window.setTimeout(() => {
      loadedNotifyTimerRef.current = 0;
      setLoadedFrameTick((value) => value + 1);
    }, 100);
  }, []);

  const evictOldestCachedFrame = useCallback((keepUrl: string) => {
    const cache = frameCacheRef.current;
    while (cache.size > FRAME_CACHE_MAX_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined || oldest === keepUrl) {
        break;
      }
      cache.delete(oldest);
      const oldObjectUrl = frameObjectUrlsRef.current.get(oldest);
      frameObjectUrlsRef.current.delete(oldest);
      if (oldObjectUrl) {
        window.setTimeout(() => URL.revokeObjectURL(oldObjectUrl), BLOB_REVOKE_DELAY_MS);
      }
    }
  }, []);

  const ensureFrame = useCallback(
    async (entry: RadarTimelineEntry): Promise<EnsureFrameResult> => {
      const url = buildFrameUrl(entry);
      const cached = frameCacheRef.current.get(url);
      if (cached) {
        markFrameLoaded(entry.time);
        return { ok: true, blob: cached, staleRateLimited: false };
      }
      const inFlight = frameInFlightRef.current.get(url);
      if (inFlight) {
        return inFlight;
      }
      const request = (async (): Promise<EnsureFrameResult> => {
        try {
          const response = await fetch(url);
          if (!response.ok) {
            const body = (await response.json().catch(() => ({}))) as {
              error?: { code?: RadarErrorCode };
            };
            return { ok: false, code: body.error?.code ?? "upstream_error" };
          }
          const blob = await response.blob();
          frameCacheRef.current.set(url, blob);
          evictOldestCachedFrame(url);
          markFrameLoaded(entry.time);
          return {
            ok: true,
            blob,
            staleRateLimited: response.headers.get("X-Radar-Stale") === "rate_limited",
          };
        } catch {
          return { ok: false, code: "upstream_error" };
        } finally {
          frameInFlightRef.current.delete(url);
        }
      })();
      frameInFlightRef.current.set(url, request);
      return request;
    },
    [evictOldestCachedFrame, markFrameLoaded],
  );

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  useEffect(() => {
    selectedTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    onTimeChangeRef.current = onTimeChange;
  }, [onTimeChange]);

  useEffect(() => {
    onSharedTimeExpiredRef.current = onSharedTimeExpired;
  }, [onSharedTimeExpired]);

  useEffect(() => {
    onSharedViewChangeRef.current = onSharedViewChange;
  }, [onSharedViewChange]);

  // A shared link asks for a specific frame: jump to it once it is on the
  // timeline. When it is not there (aged out of the radar window, or not a
  // known step) the radar stays on "now" and the caller is told why.
  useEffect(() => {
    if (!pendingSharedTime || loadState.status !== "ready" || times.length === 0) {
      return;
    }
    const found = findSharedTimeIndex(timeline, pendingSharedTime);
    if (found >= 0) {
      applyPlayback({ type: "shared-link-landed" });
      setIndex(found);
      setInitialIndex((previous) => previous ?? found);
      setPendingSharedTime(null);
    } else if (forecastState.status === "ready" || forecastState.status === "unavailable") {
      onSharedTimeExpiredRef.current?.();
      setPendingSharedTime(null);
      setInitialIndex((previous) => previous ?? (nowIndexOf(timeline) >= 0 ? nowIndexOf(timeline) : 0));
    }
  }, [applyPlayback, pendingSharedTime, loadState.status, times.length, timeline, forecastState.status]);

  // Keep the shared URL in step with the frame on screen (not while playing).
  useEffect(() => {
    if (pendingSharedTime || playing || !currentEntry) {
      return;
    }
    const onNow = index === nowIndex || nowIndex < 0;
    onTimeChangeRef.current?.(onNow ? null : formatSharedTime(currentEntry.time));
  }, [pendingSharedTime, playing, currentEntry, index, nowIndex]);

  useEffect(() => {
    playbackSessionRef.current = playbackSession;
    playingRef.current = playbackSession.playing;
  }, [playbackSession]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPrefersReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const fetchForecastTimes = useCallback(async () => {
    // Keep a previously loaded forecast while revalidating (no flicker).
    setForecastState((previous) =>
      previous.status === "ready" ? previous : { status: "loading" },
    );
    try {
      const response = await fetch("/api/radar/forecast/times");
      const body: unknown = await response.json().catch(() => null);
      const parsed = response.ok ? parseForecastTimesPayload(body) : null;
      if (!parsed) {
        setForecastState({ status: "unavailable" });
        return;
      }
      setForecastState({ status: "ready", data: parsed });
    } catch {
      setForecastState({ status: "unavailable" });
    }
  }, []);

  const fetchTimes = useCallback(async () => {
    // Stamp the attempt, not the success: a pageshow/focus/visibilitychange
    // during an in-flight initial fetch must not look "infinitely old" to
    // refreshIfOld (a never-completed fetch leaves the ref at 0) and fire a
    // duplicate /api/radar/times request.
    timesFetchedAtMsRef.current = Date.now();
    setLoadState((previous) =>
      previous.status === "ready" ? previous : { status: "loading" },
    );
    setFrameLoadError(null);
    setFrameLoadErrorCode(null);
    setPrecipState("unknown");

    try {
      const response = await fetch("/api/radar/times", {
        signal: AbortSignal.timeout(TIMES_FETCH_TIMEOUT_MS),
      });
      const body: unknown = await response.json();

      if (!response.ok) {
        const code =
          typeof body === "object" &&
          body !== null &&
          "error" in body &&
          typeof (body as { error?: { code?: RadarErrorCode } }).error?.code ===
            "string"
            ? ((body as { error: { code: RadarErrorCode } }).error.code ??
              "upstream_error")
            : "upstream_error";
        setLoadState({
          status: "error",
          code,
          message: resolveRadarErrorMessage(code),
        });
        return;
      }

      const data = body as RadarTimesPayload;
      if (data.times.length === 0) {
        setLoadState({ status: "ready", data });
        setPrecipState("empty");
        void fetchForecastTimes();
        return;
      }

      setLoadState({ status: "ready", data });
      if (loadedOnceRef.current) {
        // Refresh: keep the user's selected time if it is still in the list;
        // otherwise (it aged out of the window) jump to the newest frame.
        // Do not stop playback: a silent times refresh must not pause the loop.
        const selected = selectedTimeRef.current;
        const kept = selected ? data.times.indexOf(selected) : -1;
        setIndex(kept >= 0 ? kept : Math.max(0, data.times.length - 1));
      } else {
        loadedOnceRef.current = true;
        const start = Math.max(0, data.times.length - 1);
        setIndex(start);
        setInitialIndex((previous) => previous ?? start);
      }
      // New observation list (new 5-min slot) => refetch the forecast times too.
      void fetchForecastTimes();
    } catch {
      setLoadState({
        status: "error",
        code: "upstream_error",
        message: resolveRadarErrorMessage("upstream_error"),
      });
    }
  }, [fetchForecastTimes]);

  useEffect(() => {
    fetchTimesRef.current = fetchTimes;
  }, [fetchTimes]);

  useEffect(() => {
    void fetchTimes();
    void fetchForecastTimes();
  }, [fetchTimes, fetchForecastTimes, latitude, longitude]);

  // Mobile browsers freeze timers in background tabs, so the interval below
  // never fires after a long pause: refresh as soon as the page is back.
  useEffect(() => {
    const refreshIfOld = () => {
      if (document.visibilityState !== "visible") {
        return;
      }
      if (Date.now() - timesFetchedAtMsRef.current > TIMES_REFRESH_INTERVAL_MS) {
        void fetchTimes();
      }
    };
    document.addEventListener("visibilitychange", refreshIfOld);
    window.addEventListener("pageshow", refreshIfOld);
    window.addEventListener("focus", refreshIfOld);
    return () => {
      document.removeEventListener("visibilitychange", refreshIfOld);
      window.removeEventListener("pageshow", refreshIfOld);
      window.removeEventListener("focus", refreshIfOld);
    };
  }, [fetchTimes]);

  useEffect(() => {
    if (!mapFirst) {
      return;
    }
    setNoticesHost(document.getElementById("map-first-notices-root"));
  }, [mapFirst]);

  // Refresh the times list at most once a minute while the latest frame is
  // older than 4 minutes. Never fetch straight from this effect: every fetch
  // sets a new loadState, so an immediate call looped (endless /api/radar/times
  // requests and frame reloads) whenever KNMI lagged > 4 min, e.g. the keyed
  // WMS, which is typically 10–20 min behind.
  const latestRadarTime = loadState.status === "ready" ? loadState.data.defaultTime : null;
  useEffect(() => {
    if (!latestRadarTime) {
      return;
    }
    const refreshIfStale = () => {
      if (document.visibilityState === "hidden") {
        return;
      }
      const ageMs = Date.now() - new Date(latestRadarTime).getTime();
      if (ageMs > 4 * 60 * 1000) {
        void fetchTimes();
      }
    };
    const id = window.setInterval(refreshIfStale, TIMES_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [latestRadarTime, fetchTimes]);

  useEffect(() => {
    if (!currentEntry || !currentTime) {
      setFrameUrl(null);
      return;
    }

    let cancelled = false;
    const url = buildFrameUrl(currentEntry);
    const phase = currentEntry.phase;

    async function loadFrame() {
      setFrameLoadError(null);
      setFrameLoadErrorCode(null);
      try {
        const result = await ensureFrame(currentEntry);
        if (cancelled) {
          return;
        }
        if (!result.ok) {
          const code = result.code;
          // A rejected time means our times list is outdated (e.g. from a
          // stale cache): fetch a fresh list and recover silently. Only
          // show the error if that already happened in the last 30 s.
          if (
            code === "invalid_params" &&
            Date.now() - frameRecoveryAtMsRef.current > FRAME_RECOVERY_THROTTLE_MS
          ) {
            frameRecoveryAtMsRef.current = Date.now();
            void fetchTimesRef.current();
            return;
          }
          setFrameLoadError(resolveRadarErrorMessage(code));
          setFrameLoadErrorCode(code);
          if (code !== "rate_limited") {
            setFrameUrl(null);
          }
          return;
        }
        if (result.staleRateLimited) {
          setFrameLoadError(resolveRadarErrorMessage("rate_limited"));
          setFrameLoadErrorCode("rate_limited");
        }

        const blob = result.blob;

        let hasPrecip = framePrecipCacheRef.current.get(url);
        if (hasPrecip === undefined) {
          hasPrecip = await radarBlobHasPrecipitation(blob);
          framePrecipCacheRef.current.set(url, hasPrecip);
        }

        if (cancelled) {
          return;
        }

        setFrameHasPrecipitation(hasPrecip);

        // Precipitation window stays based on the latest observation frame only.
        if (
          phase === "observation" &&
          indexRef.current === nowIndex &&
          precipState === "unknown"
        ) {
          setPrecipState(hasPrecip ? "has_precip" : "empty");
        }

        let objectUrl = frameObjectUrlsRef.current.get(url);
        if (!objectUrl) {
          objectUrl = URL.createObjectURL(blob);
          frameObjectUrlsRef.current.set(url, objectUrl);
        }
        setFrameUrl(objectUrl);
      } catch {
        if (!cancelled) {
          setFrameLoadError(resolveRadarErrorMessage("upstream_error"));
          setFrameLoadErrorCode("upstream_error");
          setFrameUrl(null);
        }
      }
    }

    void loadFrame();

    return () => {
      cancelled = true;
    };
  }, [currentTime, currentEntry, nowIndex, precipState, ensureFrame]);

  // Blob URLs live as long as their cached frame; revoke them all on unmount.
  useEffect(() => {
    const objectUrls = frameObjectUrlsRef.current;
    return () => {
      for (const objectUrl of objectUrls.values()) {
        URL.revokeObjectURL(objectUrl);
      }
      objectUrls.clear();
      window.clearTimeout(loadedNotifyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!playing || timeline.length < 2 || prefersReducedMotion) {
      return;
    }

    let cancelled = false;
    let timeoutId = 0;
    let waitedMs = 0;
    let waitedOnIndex = indexRef.current;

    const schedule = () => {
      const currentIndex = indexRef.current;
      if (waitedOnIndex !== currentIndex) {
        waitedMs = 0;
        waitedOnIndex = currentIndex;
      }
      const loaded = loadedIndicesForTimes(
        timeline.map((entry) => entry.time),
        loadedFrameTimesRef.current,
      );
      const tick = decidePlaybackTick({
        currentIndex,
        length: timeline.length,
        loaded,
        alreadyWaitedMs: waitedMs,
      });

      timeoutId = window.setTimeout(() => {
        if (cancelled || !playingRef.current) {
          return;
        }
        if (tick.kind === "wait") {
          waitedMs += tick.delayMs;
          schedule();
          return;
        }
        waitedMs = 0;
        waitedOnIndex = tick.nextIndex;
        setIndex(tick.nextIndex);
        indexRef.current = tick.nextIndex;
        schedule();
      }, tick.delayMs);
    };

    schedule();

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [playing, timeline, prefersReducedMotion]);

  // Prefetch the shown frame first, then the rest of the loop, with a cap
  // on parallel requests so the current image is not starved.
  useEffect(() => {
    if (timeline.length < 2) {
      return;
    }
    let cancelled = false;
    const start = indexRef.current;
    const order = playbackOrder(start, timeline.length);
    let cursor = 0;

    const worker = async () => {
      while (!cancelled) {
        const position = cursor;
        cursor += 1;
        if (position >= order.length) {
          return;
        }
        const entry = timeline[order[position]];
        if (!entry) {
          continue;
        }
        await ensureFrame(entry);
      }
    };

    void Promise.all(
      Array.from({ length: PLAYBACK_FETCH_CONCURRENCY }, () => worker()),
    );

    return () => {
      cancelled = true;
    };
  }, [timeline, ensureFrame]);

  useEffect(() => {
    applyPlayback({
      type: "consider-auto-start",
      framesReady: canAutoStart({
        length: timeline.length,
        currentIndex: index,
        loaded: loadedIndices,
      }),
      reducedMotion: prefersReducedMotion,
      holdForSharedLink: pendingSharedTime !== null || sharedViewActive,
    });
  }, [
    applyPlayback,
    index,
    loadedIndices,
    pendingSharedTime,
    prefersReducedMotion,
    sharedViewActive,
    timeline.length,
  ]);

  // Turning the model layer on retries immediately when the initial background load failed.
  useEffect(() => {
    if (modelLayerOn && !modelGrid) {
      void fetchModelGrid();
    }
  }, [modelLayerOn, modelGrid, fetchModelGrid]);

  const handleToggleModelLayer = useCallback(() => {
    setModelLayerPref(modelLayerOn ? "off" : "on");
  }, [modelLayerOn, setModelLayerPref]);

  const handleToggleAtmosphere = useCallback(() => {
    setAtmosphereOn((value) => !value);
  }, [setAtmosphereOn]);

  const handleAtmosphereLevelChange = useCallback(
    (next: string) => setAtmosphereLevelId(next),
    [setAtmosphereLevelId],
  );

  const handleToggleClouds = useCallback(() => {
    setCloudsOn((value) => !value);
  }, [setCloudsOn]);

  const handleCloudBandChange = useCallback(
    (next: string) => setCloudBandId(next),
    [setCloudBandId],
  );

  const modelAtMs = currentTime ? Date.parse(currentTime) : modelNowMs;
  const modelHourIndex =
    modelGrid && Number.isFinite(modelAtMs)
      ? modelGridHourIndex(modelGrid.times, modelAtMs)
      : -1;
  const modelValidTime = modelGrid && modelHourIndex >= 0 ? modelGrid.times[modelHourIndex] : null;
  const modelHourValues = useMemo(
    () =>
      modelGrid && modelHourIndex >= 0
        ? modelGridValuesAt(modelGrid, modelHourIndex)
        : NO_MODEL_VALUES,
    [modelGrid, modelHourIndex],
  );
  const modelValues = modelLayerOn ? modelHourValues : NO_MODEL_VALUES;
  const mapStations = useMemo(
    () =>
      withModelConditions(stationsData?.stations ?? NO_STATIONS, modelHourValues, modelValidTime),
    [stationsData, modelHourValues, modelValidTime],
  );
  const modelStatus: ModelLayerStatus = !modelLayerOn
    ? "off"
    : modelValues.length > 0
      ? "ready"
      : modelGridFailed || (modelGrid && modelHourIndex < 0)
        ? "unavailable"
        : "loading";
  const modelToggle = (
    <ModelLayerToggle
      on={modelLayerOn}
      status={modelStatus}
      validTime={modelValidTime}
      summary={modelValidTime ? modelGridSummary(modelValues, modelValidTime) : null}
      zoomHidden={modelZoomHidden}
      onToggle={handleToggleModelLayer}
      mapFirst={mapFirst}
    />
  );

  const atmosphereAtMs = currentTime ? Date.parse(currentTime) : modelNowMs;
  const atmosphereHour =
    atmosphere && Number.isFinite(atmosphereAtMs)
      ? atmosphereHourIndex(atmosphere.times, atmosphereAtMs)
      : -1;
  const atmosphereValidTime =
    atmosphere && atmosphereHour >= 0 ? atmosphere.times[atmosphereHour] : null;
  const atmosphereSamples: AtmosphereSample[] =
    atmosphereOn && atmosphere && atmosphereHour >= 0
      ? atmosphereSamplesAt(atmosphere, atmosphereLevelId, atmosphereHour)
      : NO_ATMOSPHERE_SAMPLES;
  const atmosphereStatus: AtmosphereLayerStatus = !atmosphereOn
    ? "off"
    : atmosphereSamples.length > 0
      ? "ready"
      : atmosphereFailed || (atmosphere && atmosphereHour < 0)
        ? "unavailable"
        : "loading";
  const atmosphereToggle = (
    <AtmosphereToggle
      on={atmosphereOn}
      status={atmosphereStatus}
      levelId={atmosphereLevelId}
      validTime={atmosphereValidTime}
      onToggle={handleToggleAtmosphere}
      onLevelChange={handleAtmosphereLevelChange}
      mapFirst={mapFirst}
    />
  );

  const cloudsAtMs = currentTime ? Date.parse(currentTime) : modelNowMs;
  const cloudsHour =
    clouds && Number.isFinite(cloudsAtMs) ? cloudsHourIndex(clouds.times, cloudsAtMs) : -1;
  const cloudsValidTime = clouds && cloudsHour >= 0 ? clouds.times[cloudsHour] : null;
  const cloudSamples: CloudSample[] =
    cloudsOn && clouds && cloudsHour >= 0
      ? cloudSamplesAt(clouds, cloudBandId, cloudsHour)
      : NO_CLOUD_SAMPLES;
  const cloudsStatus: CloudsLayerStatus = !cloudsOn
    ? "off"
    : clouds && cloudsHour >= 0
      ? "ready"
      : cloudsFailed || (clouds && cloudsHour < 0)
        ? "unavailable"
        : "loading";
  const cloudsToggle = (
    <CloudsToggle
      on={cloudsOn}
      status={cloudsStatus}
      bandId={cloudBandId}
      validTime={cloudsValidTime}
      onToggle={handleToggleClouds}
      onBandChange={handleCloudBandChange}
      mapFirst={mapFirst}
    />
  );

  // Fetch pan-European RainViewer radar frames when Europa mode is active.
  useEffect(() => {
    if (region !== "eu") {
      return;
    }
    let cancelled = false;
    const loadEuRadar = async () => {
      try {
        const res = await fetch("/api/radar/eu");
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as EuRadarTimesResponse;
        if (!cancelled && Array.isArray(data.frames) && data.frames.length > 0) {
          setEuRadar(data);
        }
      } catch {
        // Keep previous frames if refresh fails.
      }
    };
    void loadEuRadar();
    const id = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void loadEuRadar();
    }, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [region]);

  const euRadarFrames =
    region === "eu" ? (euRadar?.frames ?? NO_EU_RADAR_FRAMES) : NO_EU_RADAR_FRAMES;
  const activeEuRadarIndex = useMemo(
    () => selectEuRadarFrameIndex(euRadarFrames, currentTime, euRadar?.defaultTime),
    [euRadarFrames, currentTime, euRadar?.defaultTime],
  );

  const handleTogglePlay = () => {
    applyPlayback({ type: "user-toggle-play", reducedMotion: prefersReducedMotion });
  };

  const showEmptyWindow =
    loadState.status === "ready" &&
    (times.length === 0 || precipState === "empty");

  const showForecastNote =
    loadState.status === "ready" && forecastState.status === "unavailable";
  // "Radar loopt achter" is based on the latest OBSERVATION time, regardless
  // of which timeline frame is currently shown.
  const frameLagNotice =
    loadState.status === "ready" &&
    loadState.data.defaultTime &&
    Date.now() - new Date(loadState.data.defaultTime).getTime() > 20 * 60 * 1000
      ? "Radar loopt achter"
      : null;

  const activeMapPrecipitation =
    region === "eu"
      ? euRadarFrames.length > 0 && activeEuRadarIndex >= 0
      : frameHasPrecipitation;

  const controlsProps = {
    timeline,
    nowIndex,
    index,
    playing,
    onIndexChange: (next: number) => {
      applyPlayback({ type: "user-seek" });
      setIndex(next);
    },
    onTogglePlay: handleTogglePlay,
    onStepBack: () => {
      applyPlayback({ type: "user-seek" });
      setIndex((value) => Math.max(0, value - 1));
    },
    onStepForward: () => {
      applyPlayback({ type: "user-seek" });
      setIndex((value) => Math.min(timeline.length - 1, value + 1));
    },
    disabled:
      frameLoadErrorCode !== null && frameLoadErrorCode !== "rate_limited",
    playDisabled: prefersReducedMotion,
    reducedMotion: prefersReducedMotion,
    lagNotice: frameLagNotice,
    loadedIndices,
    initialIndex,
    precipitationActive: activeMapPrecipitation,
  } as const;

  const radarBarCollapsible = Boolean(mapFirst) && !isDesktopLayout;
  const mobileLayersOpen = radarBarCollapsible && !radarBarCollapsedPref;
  const activeExtraLayersCount =
    region === "nl"
      ? (modelLayerOn ? 1 : 0) + (atmosphereOn ? 1 : 0) + (cloudsOn ? 1 : 0)
      : 0;

  useEffect(() => {
    if (!onRadarChromeHeightChange) {
      return;
    }
    if (isDesktopLayout || hideMapChrome) {
      onRadarChromeHeightChange(0);
      return;
    }
    const el = radarChromeRef.current;
    if (!el) {
      return;
    }
    const report = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      onRadarChromeHeightChange(h);
    };
    report();
    const ro = new ResizeObserver(() => report());
    ro.observe(el);
    return () => ro.disconnect();
  }, [
    onRadarChromeHeightChange,
    isDesktopLayout,
    hideMapChrome,
    mobileLayersOpen,
    loadState.status,
    times.length,
  ]);

  // Chip only for a shared link, not when the user simply scrubs the slider.
  const sharedMomentActive =
    sharedViewActive &&
    loadState.status === "ready" &&
    times.length > 0 &&
    currentEntry !== null &&
    nowIndex >= 0 &&
    index !== nowIndex;
  const handleJumpToNow = useCallback(() => {
    applyPlayback({ type: "jump-to-now" });
    setIndex(nowIndex >= 0 ? nowIndex : Math.max(0, timeline.length - 1));
  }, [applyPlayback, nowIndex, timeline.length]);

  useEffect(() => {
    if (sharedViewActive && nowIndex >= 0 && index === nowIndex) {
      applyPlayback({ type: "shared-view-ended" });
    }
  }, [applyPlayback, sharedViewActive, index, nowIndex]);

  useEffect(() => {
    onSharedViewChangeRef.current?.(
      sharedMomentActive && currentEntry ? currentEntry.time : null,
    );
  }, [sharedMomentActive, currentEntry]);
  const sharedChip =
    sharedMomentActive && currentEntry ? (
      <SharedTimeChip time={currentEntry.time} onJumpToNow={handleJumpToNow} />
    ) : null;
  const sharedChromeClass = sharedChip ? "rain-radar-chrome-overlay--shared" : "";
  const radarBarToggle = radarBarCollapsible ? (
    <button
      type="button"
      className={`mobile-radar-layers-btn focus-ring ml-auto ${
        mobileLayersOpen ? "mobile-radar-layers-btn--open" : ""
      }`}
      onClick={() => setRadarBarCollapsedPref((collapsed) => !collapsed)}
      aria-label={mobileLayersOpen ? "Kaartlagen en legenda sluiten" : "Kaartlagen en legenda openen"}
      aria-expanded={mobileLayersOpen}
      aria-controls="rain-radar-mobile-layers"
      data-testid="rain-radar-bar-toggle"
    >
      <IconLayers className="h-4 w-4 shrink-0" />
      <span>{mobileLayersOpen ? "Sluit" : activeExtraLayersCount > 0 ? `Lagen (${activeExtraLayersCount})` : "Lagen"}</span>
    </button>
  ) : null;

  const controls =
    loadState.status === "ready" && times.length > 0 ? (
      <RainRadarControls {...controlsProps} mapFirst={mapFirst} trailing={radarBarToggle} />
    ) : null;

  const hasStatusNotices =
    loadState.status === "loading" ||
    loadState.status === "error" ||
    Boolean(frameLoadError) ||
    showEmptyWindow ||
    showForecastNote;

  const statusBlocks = (
    <>
      {loadState.status === "loading" ? (
        <StationDataNotice
          message="Regenradar laden…"
          testId="rain-radar-loading"
        />
      ) : null}

      {loadState.status === "error" ? (
        <AppAlert message={loadState.message} testId="rain-radar-error">
          <button
            type="button"
            className="focus-ring font-medium underline underline-offset-2"
            onClick={() => void fetchTimes()}
          >
            Opnieuw proberen
          </button>
        </AppAlert>
      ) : null}

      {frameLoadError ? (
        <AppAlert message={frameLoadError} testId="rain-radar-frame-error" />
      ) : null}

      {showEmptyWindow ? (
        <StationDataNotice
          message="Geen neerslag in het afgelopen uur."
          testId="rain-radar-empty"
        />
      ) : null}

      {showForecastNote ? (
        <StationDataNotice
          message="Verwachting tijdelijk niet beschikbaar; alleen waarnemingen."
          testId="rain-radar-forecast-note"
        />
      ) : null}
    </>
  );

  const mapNode =
    loadState.status === "ready" && times.length > 0 ? (
      <RainRadarMap
        latitude={latitude}
        longitude={longitude}
        placeName={placeName}
        frameUrl={frameUrl}
        frameTime={currentTime}
        layoutEpoch={layoutEpoch}
        fitPadding={fitPadding}
        preferNlFill={mapFirst}
        onFrameOverlayError={() =>
          setFrameLoadError(resolveRadarErrorMessage("upstream_error"))
        }
        stations={region === "eu" ? NO_STATIONS : mapStations}
        modelValues={region === "eu" ? NO_MODEL_VALUES : modelValues}
        atmosphereSamples={region === "eu" ? NO_ATMOSPHERE_SAMPLES : atmosphereSamples}
        cloudSamples={region === "eu" ? NO_CLOUD_SAMPLES : cloudSamples}
        cloudsOn={region === "eu" ? false : cloudsOn}
        warnings={region === "eu" ? [] : warnings}
        onModelZoomHiddenChange={setModelZoomHidden}
        selectedStationId={region === "eu" ? null : selectedStationId}
        onStationSelect={onStationSelect}
        hideMapChrome={hideMapChrome}
        region={region}
        euCities={euCities}
        euRadarFrames={euRadarFrames}
        activeEuRadarIndex={activeEuRadarIndex}
        onEuCitySelect={onEuCitySelect}
        className={
          mapFirst
            ? "rain-radar-map--fullscreen h-full w-full overflow-hidden rounded-none border-0"
            : undefined
        }
      />
    ) : mapFirst ? (
      <RainRadarMap
        latitude={latitude}
        longitude={longitude}
        placeName={placeName}
        frameUrl={null}
        frameTime={null}
        layoutEpoch={layoutEpoch}
        fitPadding={fitPadding}
        preferNlFill
        stations={region === "eu" ? NO_STATIONS : mapStations}
        modelValues={region === "eu" ? NO_MODEL_VALUES : modelValues}
        atmosphereSamples={region === "eu" ? NO_ATMOSPHERE_SAMPLES : atmosphereSamples}
        cloudSamples={region === "eu" ? NO_CLOUD_SAMPLES : cloudSamples}
        cloudsOn={region === "eu" ? false : cloudsOn}
        warnings={region === "eu" ? [] : warnings}
        onModelZoomHiddenChange={setModelZoomHidden}
        selectedStationId={region === "eu" ? null : selectedStationId}
        onStationSelect={onStationSelect}
        hideMapChrome={hideMapChrome}
        region={region}
        euCities={euCities}
        euRadarFrames={euRadarFrames}
        activeEuRadarIndex={activeEuRadarIndex}
        onEuCitySelect={onEuCitySelect}
        className="rain-radar-map--fullscreen h-full w-full overflow-hidden rounded-none border-0"
      />
    ) : null;

  if (mapFirst) {
    return (
      <section
        aria-labelledby="radar-heading"
        className="rain-radar-section--map-first"
        data-testid="rain-radar-section"
      >
        <h2 id="radar-heading" className="sr-only">
          Regenradar
        </h2>
        {/* Chrome first in the DOM: the radar bar (and the model toggle) come
            before the map markers in the tab order; z-index keeps it on top. */}
        <div className="map-first-chrome-layer" data-testid="rain-radar-ui-layer">
          {loadState.status === "ready" && times.length > 0 && !hideMapChrome ? (
            radarBarCollapsible ? (
              <div
                ref={radarChromeRef}
                id="rain-radar-chrome"
                className={`rain-radar-chrome-overlay rain-radar-chrome-overlay--mobile-slim ${
                  mobileLayersOpen ? "rain-radar-chrome-overlay--layers-open" : ""
                } ${sharedChromeClass}`}
                data-testid="rain-radar-chrome"
                data-collapsed={mobileLayersOpen ? "false" : "true"}
                data-phase={currentEntry?.phase}
              >
                <span className="radar-chrome-phase-line" aria-hidden="true" />
                {mobileLayersOpen ? (
                  <div
                    id="rain-radar-mobile-layers"
                    className="mobile-radar-layers-panel"
                    data-testid="mobile-radar-layers-panel"
                  >
                    {region === "nl" ? (
                      <div className="mobile-radar-layers-toggles">
                        {modelToggle}
                        {atmosphereToggle}
                        {cloudsToggle}
                      </div>
                    ) : null}
                    <RainRadarLegend
                      mapFirst
                      atmosphereOn={region === "nl" && atmosphereOn}
                      cloudsOn={region === "nl" && cloudsOn}
                    />
                  </div>
                ) : null}
                {sharedChip}
                {controls}
              </div>
            ) : (
              <div
                ref={radarChromeRef}
                id="rain-radar-chrome"
                className={`rain-radar-chrome-overlay rain-radar-chrome-overlay--map-first ${sharedChromeClass}`}
                data-testid="rain-radar-chrome"
                data-phase={currentEntry?.phase}
              >
                <span className="radar-chrome-phase-line" aria-hidden="true" />
                {sharedChip}
                {region === "nl" ? modelToggle : null}
                {region === "nl" ? atmosphereToggle : null}
                {region === "nl" ? cloudsToggle : null}
                {controls}
                <RainRadarLegend
                  mapFirst
                  atmosphereOn={region === "nl" && atmosphereOn}
                  cloudsOn={region === "nl" && cloudsOn}
                />
              </div>
            )
          ) : null}
          {/* The model zoom hint floats over the map (.model-zoom-hint), as a
              sibling of the radar bar so the mini-bar variant can reposition
              it. It must never render inside the bar: a caption appearing
              there would grow the chrome, change radarChromePx/mapFitPadding
              and make the map refit (resetting the user's zoom). */}
          {region === "nl" && modelLayerOn && modelZoomHidden && !hideMapChrome ? (
            <span className="model-zoom-hint" data-testid="model-zoom-hint">
              {MODEL_GRID_ZOOM_HINT}
            </span>
          ) : null}
        </div>
        <div className="map-first-map-surface">{mapNode}</div>
        {mapFirst && noticesHost && hasStatusNotices
          ? createPortal(
              <div className="map-first-notices" data-testid="rain-radar-status">
                {statusBlocks}
              </div>,
              noticesHost,
            )
          : null}
      </section>
    );
  }

  return (
    <section
      aria-labelledby="radar-heading"
      className="flex flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm"
      data-testid="rain-radar-section"
    >
      <header className="flex flex-col gap-1">
        <h2 id="radar-heading" className="text-base font-semibold">
          Regenradar
        </h2>
        <p className="text-sm text-[var(--muted)]">
          5-minuten neerslag over Nederland, laatste circa een uur.
        </p>
      </header>
      {statusBlocks}
      {loadState.status === "ready" && times.length > 0 ? (
        <>
          {mapNode}
          {controls}
          <RainRadarLegend atmosphereOn={atmosphereOn} cloudsOn={cloudsOn} />
          {modelToggle}
          {atmosphereToggle}
          {cloudsToggle}
        </>
      ) : null}
    </section>
  );
}
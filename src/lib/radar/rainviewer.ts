import { upstreamFetch } from "@/lib/http/upstream-fetch";

const RAINVIEWER_MAPS_URL = "https://api.rainviewer.com/public/weather-maps.json";
const RAINVIEWER_TIMEOUT_MS = 8_000;
const RAINVIEWER_CACHE_MS = 2 * 60 * 1000;
/** Keep at most the last 1 hour of European radar observations (6 × 10-min slots). */
const EU_PAST_WINDOW_SECONDS = 60 * 60;

export type EuRadarFrame = {
  time: string;
  tileUrl: string;
  phase: "observation" | "forecast";
  leadMinutes: number | null;
};

export type EuRadarTimesResponse = {
  frames: EuRadarFrame[];
  defaultTime: string;
  source: {
    provider: "rainviewer";
    retrievedAt: string;
  };
};

type RainViewerRawFrame = {
  time?: number;
  path?: string;
};

type RainViewerPayload = {
  host?: string;
  radar?: {
    past?: RainViewerRawFrame[];
    nowcast?: RainViewerRawFrame[];
  };
};

let cached: { value: EuRadarTimesResponse; expiresAt: number } | null = null;

/** Build a tile URL template for MapLibre raster source (Universal Blue palette). */
export function buildRainViewerTileUrl(host: string, path: string): string {
  const cleanHost = host.replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  // Color scheme 2 = Universal Blue (clean slate-blue to violet rain scale)
  return `${cleanHost}${cleanPath}/256/{z}/{x}/{y}/2/1_1.png`;
}

export function mapRainViewerPayload(
  payload: RainViewerPayload,
  retrievedAt: string,
): EuRadarTimesResponse | null {
  const host = payload.host;
  const pastRaw = payload.radar?.past ?? [];
  const nowcastRaw = payload.radar?.nowcast ?? [];
  if (!host || pastRaw.length === 0) {
    return null;
  }

  const validPast = pastRaw.filter(
    (f): f is { time: number; path: string } =>
      typeof f.time === "number" && Number.isFinite(f.time) && typeof f.path === "string" && f.path.length > 0,
  );
  if (validPast.length === 0) {
    return null;
  }

  const latestPastSec = validPast[validPast.length - 1]!.time;
  const minPastSec = latestPastSec - EU_PAST_WINDOW_SECONDS;
  const recentPast = validPast.filter((f) => f.time >= minPastSec);

  const frames: EuRadarFrame[] = recentPast.map((f) => ({
    time: new Date(f.time * 1000).toISOString().replace(/\.\d{3}Z$/, "Z"),
    tileUrl: buildRainViewerTileUrl(host, f.path),
    phase: "observation",
    leadMinutes: null,
  }));

  for (const f of nowcastRaw) {
    if (
      typeof f.time !== "number" ||
      !Number.isFinite(f.time) ||
      typeof f.path !== "string" ||
      !f.path
    ) {
      continue;
    }
    const leadMinutes = Math.round((f.time - latestPastSec) / 60);
    if (leadMinutes <= 0) {
      continue;
    }
    frames.push({
      time: new Date(f.time * 1000).toISOString().replace(/\.\d{3}Z$/, "Z"),
      tileUrl: buildRainViewerTileUrl(host, f.path),
      phase: "forecast",
      leadMinutes,
    });
  }

  const defaultTime =
    frames.filter((f) => f.phase === "observation").at(-1)?.time ?? frames[0]!.time;

  return {
    frames,
    defaultTime,
    source: {
      provider: "rainviewer",
      retrievedAt,
    },
  };
}

/**
 * Pick the index of the European radar frame closest to `targetIsoTime`.
 * Falls back to `defaultTime` (or the latest frame) when no target time is set.
 * Returns -1 when `frames` is empty.
 */
export function selectEuRadarFrameIndex(
  frames: readonly EuRadarFrame[],
  targetIsoTime: string | null,
  defaultTime?: string,
): number {
  if (frames.length === 0) {
    return -1;
  }
  const targetMs = targetIsoTime ? Date.parse(targetIsoTime) : Number.NaN;
  if (!Number.isFinite(targetMs)) {
    if (defaultTime) {
      const defaultIdx = frames.findIndex((frame) => frame.time === defaultTime);
      if (defaultIdx >= 0) {
        return defaultIdx;
      }
    }
    return frames.length - 1;
  }
  let bestIdx = 0;
  let bestDiff = Math.abs(Date.parse(frames[0]!.time) - targetMs);
  for (let i = 1; i < frames.length; i += 1) {
    const diff = Math.abs(Date.parse(frames[i]!.time) - targetMs);
    if (diff <= bestDiff) {
      bestIdx = i;
      bestDiff = diff;
    }
  }
  return bestIdx;
}

export async function getEuRadarTimes(): Promise<EuRadarTimesResponse | null> {
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  try {
    const response = await upstreamFetch(RAINVIEWER_MAPS_URL, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(RAINVIEWER_TIMEOUT_MS),
    });
    if (!response.ok) {
      return cached?.value ?? null;
    }
    const payload = (await response.json()) as RainViewerPayload;
    const mapped = mapRainViewerPayload(payload, new Date().toISOString());
    if (!mapped) {
      return cached?.value ?? null;
    }
    cached = { value: mapped, expiresAt: now + RAINVIEWER_CACHE_MS };
    return mapped;
  } catch {
    return cached?.value ?? null;
  }
}

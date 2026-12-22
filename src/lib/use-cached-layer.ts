"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type UseCachedLayerOptions<T> = {
  endpoint: string;
  parse: (body: unknown) => T | null;
  enabled: boolean;
  refreshMs: number;
  /** Optional periodic tick (ms) to check refresh & update an external clock. */
  tickMs?: number;
  onTick?: () => void;
  onLoaded?: () => void;
};

/**
 * Fetches and caches a parameterless JSON map-layer endpoint (model grid,
 * atmosphere, clouds) with in-flight deduplication and visibility-aware refresh.
 */
export function useCachedLayer<T>({
  endpoint,
  parse,
  enabled,
  refreshMs,
  tickMs,
  onTick,
  onLoaded,
}: UseCachedLayerOptions<T>): {
  data: T | null;
  failed: boolean;
  fetchNow: () => Promise<void>;
} {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const fetchedAtMsRef = useRef(0);
  const inFlightRef = useRef(false);
  const parseRef = useRef(parse);
  parseRef.current = parse;
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;

  const fetchNow = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const response = await fetch(endpoint);
      const body: unknown = response.ok ? await response.json().catch(() => null) : null;
      const parsed = parseRef.current(body);
      if (parsed) {
        fetchedAtMsRef.current = Date.now();
        setData(parsed);
        setFailed(false);
        onLoadedRef.current?.();
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      inFlightRef.current = false;
    }
  }, [endpoint]);

  useEffect(() => {
    if (!enabled) return;

    const refreshIfDue = () => {
      if (document.visibilityState === "hidden") return;
      onTickRef.current?.();
      if (Date.now() - fetchedAtMsRef.current >= refreshMs || fetchedAtMsRef.current === 0) {
        void fetchNow();
      }
    };

    refreshIfDue();

    if (!tickMs) return;
    const id = window.setInterval(refreshIfDue, tickMs);
    document.addEventListener("visibilitychange", refreshIfDue);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", refreshIfDue);
    };
  }, [enabled, refreshMs, tickMs, fetchNow]);

  return { data, failed, fetchNow };
}

"use client";

import { useEffect, useMemo, useState } from "react";

import type { FavoritePlace } from "@/lib/location/favorites";
import {
  favoriteWeatherKey,
  serializeFavoriteCoordsParam,
  type FavoritesWeatherResponse,
  type FavoriteWeatherItem,
} from "@/lib/location/favorites-weather";
import type { ChosenLocation } from "@/lib/location/persist";
import type { WeatherForecastResponse } from "@/lib/weather/types";

const FAVORITES_WEATHER_REFRESH_MS = 10 * 60 * 1000;

/**
 * Fetches live temperatures for all saved favorite places in a single batched
 * request, overlaid with the active location's forecast so the current place
 * updates instantaneously without waiting on a round trip.
 */
export function useFavoritesWeather(
  favorites: readonly FavoritePlace[],
  activeLocation: ChosenLocation | null,
  activeForecast: WeatherForecastResponse | null,
): ReadonlyMap<string, FavoriteWeatherItem> {
  const coordsParam = useMemo(
    () => serializeFavoriteCoordsParam(favorites),
    [favorites],
  );
  const [fetched, setFetched] = useState<Record<string, FavoriteWeatherItem>>({});

  useEffect(() => {
    if (!coordsParam) {
      return;
    }

    let cancelled = false;

    const load = async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return;
      }
      try {
        const res = await fetch(
          `/api/favorites/weather?coords=${encodeURIComponent(coordsParam)}`,
        );
        if (!res.ok || cancelled) {
          return;
        }
        const body = (await res.json()) as FavoritesWeatherResponse;
        if (cancelled || !Array.isArray(body.items)) {
          return;
        }
        setFetched((prev) => {
          const next = { ...prev };
          for (const item of body.items) {
            next[item.key] = item;
          }
          return next;
        });
      } catch {
        // Keep last known readings on transient network failure.
      }
    };

    void load();
    const id = window.setInterval(() => {
      if (document.visibilityState === "hidden") {
        return;
      }
      void load();
    }, FAVORITES_WEATHER_REFRESH_MS);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [coordsParam]);

  return useMemo(() => {
    const map = new Map<string, FavoriteWeatherItem>();
    for (const [key, item] of Object.entries(fetched)) {
      map.set(key, item);
    }
    if (activeLocation && activeForecast) {
      const activeKey = favoriteWeatherKey(
        activeLocation.latitude,
        activeLocation.longitude,
      );
      map.set(activeKey, {
        key: activeKey,
        temperature2m: activeForecast.current.temperature2m,
        apparentTemperature: activeForecast.current.apparentTemperature,
        weatherCode: activeForecast.current.weatherCode,
        isDay: activeForecast.current.isDay ?? true,
      });
    }
    return map;
  }, [fetched, activeLocation, activeForecast]);
}

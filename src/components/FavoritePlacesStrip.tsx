"use client";

import { isFavorite, type FavoritePlace } from "@/lib/location/favorites";
import {
  favoriteWeatherKey,
  type FavoriteWeatherItem,
} from "@/lib/location/favorites-weather";
import type { ChosenLocation } from "@/lib/location/persist";
import { formatTempIntegerNl } from "@/lib/weather/format";
import { describeWeather } from "@/lib/weather/weather-code";

import { IconStar } from "./icons/ChromeIcons";
import { WeatherConditionIcon } from "./icons/WeatherIcons";

type FavoritePlacesStripProps = {
  favorites: readonly FavoritePlace[];
  activeLocation: ChosenLocation | null;
  weatherByKey: ReadonlyMap<string, FavoriteWeatherItem>;
  onSelectFavorite: (place: FavoritePlace) => void;
  onSaveCurrent?: () => void;
};

function isSamePlace(
  a: Pick<ChosenLocation, "latitude" | "longitude">,
  b: Pick<ChosenLocation, "latitude" | "longitude"> | null,
): boolean {
  if (!b) return false;
  return (
    a.latitude.toFixed(4) === b.latitude.toFixed(4) &&
    a.longitude.toFixed(4) === b.longitude.toFixed(4)
  );
}

export function FavoritePlacesStrip({
  favorites,
  activeLocation,
  weatherByKey,
  onSelectFavorite,
  onSaveCurrent,
}: FavoritePlacesStripProps) {
  if (favorites.length === 0) {
    return null;
  }

  const canQuickSaveCurrent = Boolean(
    activeLocation &&
      onSaveCurrent &&
      !isFavorite(favorites, activeLocation),
  );

  return (
    <nav
      aria-label="Favoriete plaatsen met actuele temperatuur"
      className="favorite-places-strip"
      data-testid="favorite-places-strip"
    >
      <div className="favorite-places-strip__track">
        {favorites.map((place) => {
          const active = isSamePlace(place, activeLocation);
          const key = favoriteWeatherKey(place.latitude, place.longitude);
          const reading = weatherByKey.get(key);
          const weather = reading ? describeWeather(reading.weatherCode) : null;
          const tempLabel = reading
            ? formatTempIntegerNl(reading.temperature2m)
            : "—°";

          return (
            <button
              key={`${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`}
              type="button"
              onClick={() => onSelectFavorite(place)}
              aria-pressed={active}
              aria-label={
                reading
                  ? `${place.name}, ${tempLabel}, ${weather?.label ?? ""}`.trim()
                  : `${place.name} openen`
              }
              data-testid="favorite-place-chip"
              data-active={active ? "true" : undefined}
              className={`favorite-place-chip focus-ring ${
                active ? "favorite-place-chip--active" : ""
              }`}
            >
              {weather ? (
                <WeatherConditionIcon
                  kind={weather.icon}
                  isDay={reading?.isDay ?? true}
                  className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                />
              ) : null}
              <span className="max-w-[8.5rem] truncate">{place.name}</span>
              <span
                className="font-mono text-xs font-semibold tabular-nums text-[var(--foreground)]"
                data-testid="favorite-place-temp"
              >
                {tempLabel}
              </span>
            </button>
          );
        })}

        {canQuickSaveCurrent && activeLocation && onSaveCurrent ? (
          <button
            type="button"
            onClick={onSaveCurrent}
            data-testid="favorite-strip-add-current"
            aria-label={`${activeLocation.name} bewaren als favoriet`}
            className="favorite-place-chip favorite-place-chip--add focus-ring"
          >
            <IconStar className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
            <span className="max-w-[7.5rem] truncate">
              Bewaar {activeLocation.name}
            </span>
          </button>
        ) : null}
      </div>
    </nav>
  );
}

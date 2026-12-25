import type { ReactNode } from "react";

import {
  formatIntegerNl,
  formatMmNl,
  formatPercentNl,
  formatUpdatedClock,
  formatWindForceNl,
  isWindstil,
  windDirectionToCompass,
} from "@/lib/weather/format";
import type { WeatherForecastResponse } from "@/lib/weather/types";
import { describeWeather } from "@/lib/weather/weather-code";

import {
  IconCloud,
  IconPrecipitation,
  IconWind,
  IconWindArrow,
  WeatherConditionIcon,
} from "./icons/WeatherIcons";
import { WeatherCardBadge } from "./WeatherCardBadge";

type CurrentWeatherCardProps = {
  placeName: string;
  forecast: WeatherForecastResponse;
  /** Shared radar moment («t») on screen; the card is not «Nu» then. */
  sharedMoment?: string | null;
};

export function CurrentWeatherCard({
  placeName,
  forecast,
  sharedMoment = null,
}: CurrentWeatherCardProps) {
  const { current, source } = forecast;
  const temp = formatIntegerNl(current.temperature2m);
  const precip = formatMmNl(current.precipitation);
  const wind = formatWindForceNl(current.windSpeed10m);
  const calm = isWindstil(current.windSpeed10m);
  const compass = windDirectionToCompass(current.windDirection10m);
  const updated = formatUpdatedClock(current.time);
  const weather = describeWeather(current.weatherCode);
  const primaryModel = source.primaryLabel ?? "KNMI HARMONIE-AROME";
  const primaryRes = source.primaryResolution ?? "2 km";
  const secondaryModel = source.secondaryLabel ?? "ECMWF IFS";

  return (
    <section
      aria-labelledby="current-weather-heading"
      className="weather-editorial-card rounded-xl border border-[var(--border)] bg-[var(--card)] p-5"
      data-testid="current-weather-card"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h2
            id="current-weather-heading"
            className="text-base font-semibold tracking-tight text-[var(--foreground)]"
          >
            {sharedMoment ? `Gedeeld beeld · ${placeName}` : `Nu · ${placeName}`}
          </h2>
          <WeatherCardBadge>Verwachting (model)</WeatherCardBadge>
        </div>
        <p className="font-mono text-[11px] tabular-nums text-[var(--muted)]">
          Modeltijd {updated}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <p className="text-[3.25rem] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--foreground)]">
          {temp}
          <span className="ml-0.5 text-2xl font-medium text-[var(--muted)]">°C</span>
        </p>
        <div
          className="flex items-center gap-2.5 text-[var(--foreground)]"
          data-testid="weather-description"
        >
          <WeatherConditionIcon
            kind={weather.icon}
            isDay={current.isDay ?? true}
            className="text-[var(--accent)]"
          />
          <span className="text-base font-medium leading-snug">{weather.label}</span>
        </div>
      </div>

      <ul className="mt-5 grid grid-cols-3 divide-x divide-[var(--border)] border-y border-[var(--border)] py-3">
        <MetricItem
          icon={<IconPrecipitation className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[var(--accent)]" />}
          label="Neerslag"
          value={precip}
        />
        <MetricItem
          icon={<IconWind className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[var(--accent)]" />}
          label="Wind"
          value={
            <span className="inline-flex items-center gap-1.5">
              {calm ? null : (
                <IconWindArrow
                  className="h-3.5 w-3.5 text-[var(--accent)]"
                  directionDeg={current.windDirection10m}
                />
              )}
              <span>{calm ? wind : `${wind} · ${compass}`}</span>
            </span>
          }
        />
        <MetricItem
          icon={<IconCloud className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[var(--accent)]" />}
          label="Bewolking"
          value={formatPercentNl(current.cloudCover)}
        />
      </ul>

      <p
        className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-[var(--muted)]"
        data-testid="active-model-strip"
      >
        <span className="font-medium text-[var(--foreground)]/80">
          {primaryModel}{" "}
          <span className="font-mono text-[10px] text-[var(--muted)]">({primaryRes})</span>
        </span>
        <span className="font-mono text-[10px] text-[var(--muted)]">
          + {secondaryModel}
        </span>
      </p>
    </section>
  );
}

function MetricItem({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
}) {
  return (
    <li className="flex min-w-0 flex-col gap-1 px-2 first:pl-0 last:pr-0 sm:px-2.5">
      <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.03em] text-[var(--muted)] sm:gap-1.5 sm:text-[11px] sm:tracking-[0.06em]">
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <p className="text-[13px] font-semibold tabular-nums text-[var(--foreground)]">
        {value}
      </p>
    </li>
  );
}
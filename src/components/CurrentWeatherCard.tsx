import type { ReactNode } from "react";

import {
  formatIntegerNl,
  formatMmNl,
  formatPercentNl,
  formatTempIntegerNl,
  formatUpdatedClock,
  formatWindForceNl,
  isWindstil,
  windDirectionToCompass,
} from "@/lib/weather/format";
import { computeSunSchedule } from "@/lib/weather/sun-schedule";
import type { WeatherForecastResponse } from "@/lib/weather/types";
import { describeWeather } from "@/lib/weather/weather-code";

import {
  IconCloud,
  IconHumidity,
  IconPrecipitation,
  IconSunrise,
  IconSunset,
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
  const { current, daily, source } = forecast;
  const temp = formatIntegerNl(current.temperature2m);
  const feelsLike =
    current.apparentTemperature !== undefined
      ? formatTempIntegerNl(current.apparentTemperature)
      : null;
  const humidity =
    current.relativeHumidity2m !== undefined
      ? formatPercentNl(current.relativeHumidity2m)
      : null;
  const precip = formatMmNl(current.precipitation);
  const wind = formatWindForceNl(current.windSpeed10m);
  const calm = isWindstil(current.windSpeed10m);
  const compass = windDirectionToCompass(current.windDirection10m);
  const updated = formatUpdatedClock(current.time);
  const weather = describeWeather(current.weatherCode);
  const sunSchedule = computeSunSchedule(current.time, daily);
  const primaryModel = source.primaryLabel ?? "KNMI HARMONIE-AROME";
  const primaryRes = source.primaryResolution ?? "2 km";
  const secondaryModel = source.secondaryLabel ?? "ECMWF IFS";

  return (
    <section
      aria-labelledby="current-weather-heading"
      className="weather-editorial-card rounded-xl border border-[var(--border)] bg-[var(--card)] p-5"
      data-testid="current-weather-card"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2
          id="current-weather-heading"
          className="min-w-0 truncate text-[15px] font-semibold tracking-tight text-[var(--foreground)]"
        >
          {sharedMoment ? `Gedeeld beeld · ${placeName}` : `Nu · ${placeName}`}
        </h2>
        <div className="flex shrink-0 items-baseline gap-1.5 whitespace-nowrap">
          <span className="font-mono text-[11px] tabular-nums text-[var(--muted)]">
            {updated}
          </span>
          <WeatherCardBadge>Verwachting (model)</WeatherCardBadge>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[3.25rem] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--foreground)]">
            {temp}
            <span className="ml-0.5 text-2xl font-medium text-[var(--muted)]">°C</span>
          </p>
          {feelsLike !== null ? (
            <p
              className="mt-1.5 text-xs font-medium tabular-nums text-[var(--muted)]"
              data-testid="current-feels-like"
            >
              Voelt als{" "}
              <span className="font-semibold text-[var(--foreground)]">
                {feelsLike}
              </span>
            </p>
          ) : null}
        </div>
        <div
          className="flex items-center gap-2.5 text-[var(--foreground)]"
          data-testid="weather-description"
        >
          <WeatherConditionIcon
            kind={weather.icon}
            isDay={current.isDay ?? true}
            className="text-[var(--accent)]"
          />
          <span className="text-[15px] font-medium leading-snug">{weather.label}</span>
        </div>
      </div>

      <ul
        className={`mt-5 grid border-y border-[var(--border)] ${
          humidity !== null
            ? "grid-cols-2 divide-y divide-[var(--border)]"
            : "grid-cols-3 divide-x divide-[var(--border)] py-3"
        }`}
      >
        <MetricItem
          icon={<IconPrecipitation className="h-3.5 w-3.5 text-[var(--accent)]" />}
          label="Neerslag"
          value={precip}
          gridMode={humidity !== null ? "2x2-left" : "3col"}
        />
        <MetricItem
          icon={<IconWind className="h-3.5 w-3.5 text-[var(--accent)]" />}
          label="Wind"
          value={
            <span className="inline-flex items-center gap-1.5">
              {calm ? null : (
                <IconWindArrow
                  className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                  directionDeg={current.windDirection10m}
                />
              )}
              <span>{calm ? wind : `${wind} · ${compass}`}</span>
            </span>
          }
          gridMode={humidity !== null ? "2x2-right" : "3col"}
        />
        {humidity !== null ? (
          <MetricItem
            icon={<IconHumidity className="h-3.5 w-3.5 text-[var(--accent)]" />}
            label="Luchtvochtigheid"
            value={humidity}
            gridMode="2x2-left"
            testId="current-humidity"
          />
        ) : null}
        <MetricItem
          icon={<IconCloud className="h-3.5 w-3.5 text-[var(--accent)]" />}
          label="Bewolking"
          value={formatPercentNl(current.cloudCover)}
          gridMode={humidity !== null ? "2x2-right" : "3col"}
        />
      </ul>

      {sunSchedule ? (
        <div
          className="mt-4 border-b border-[var(--border)] pb-3.5"
          data-testid="current-sun-schedule"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <span className="font-medium text-[var(--muted)]">Zon &amp; daglicht</span>
            <span
              className="tabular-nums text-[var(--muted)]"
              data-testid="current-sun-status"
            >
              {sunSchedule.statusNl}
            </span>
          </div>

          <div
            className="relative mt-2.5 h-1.5 w-full rounded-full bg-[var(--border)]"
            role="progressbar"
            aria-label="Voortgang van het daglicht"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(sunSchedule.progress * 100)}
          >
            <div
              className={`h-full rounded-full transition-[width] duration-300 ${
                sunSchedule.phase === "daylight"
                  ? "bg-[var(--sun-track)]"
                  : "bg-[var(--sun-track)]/40"
              }`}
              style={{ width: `${Math.round(sunSchedule.progress * 100)}%` }}
            />
            <span
              aria-hidden="true"
              className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--card)] ${
                sunSchedule.phase === "daylight"
                  ? "bg-[var(--sun-marker)] shadow-xs"
                  : "bg-[var(--muted)]"
              }`}
              style={{
                left: `clamp(5px, ${Math.round(sunSchedule.progress * 100)}%, calc(100% - 5px))`,
              }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-xs tabular-nums">
            <span
              className="inline-flex items-center gap-1.5 text-[var(--foreground)]"
              data-testid="current-sunrise"
            >
              <IconSunrise className="h-3.5 w-3.5 text-[var(--sun-marker)]" />
              <span className="text-[var(--muted)]">Op</span>
              <span className="font-mono font-medium">{sunSchedule.sunriseClock}</span>
            </span>
            <span
              className="inline-flex items-center gap-1.5 text-[var(--foreground)]"
              data-testid="current-sunset"
            >
              <span className="text-[var(--muted)]">Onder</span>
              <span className="font-mono font-medium">{sunSchedule.sunsetClock}</span>
              <IconSunset className="h-3.5 w-3.5 text-[var(--sun-marker)]" />
            </span>
          </div>
        </div>
      ) : null}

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
  gridMode,
  testId,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  gridMode: "3col" | "2x2-left" | "2x2-right";
  testId?: string;
}) {
  const cellClasses =
    gridMode === "3col"
      ? "px-2 first:pl-0 last:pr-0 sm:px-2.5"
      : gridMode === "2x2-left"
        ? "py-2.5 pr-3 border-r border-[var(--border)]"
        : "py-2.5 pl-3";

  return (
    <li className={`flex min-w-0 flex-col gap-1 ${cellClasses}`} data-testid={testId}>
      <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <p className="text-[13px] font-semibold tabular-nums text-[var(--foreground)]">
        {value}
      </p>
    </li>
  );
}
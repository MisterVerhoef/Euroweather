import { useMemo } from "react";

import {
  formatIntegerNl,
  formatMmNl,
  formatTempIntegerNl,
  formatWindForceShortNl,
  isWindstil,
  windDirectionToCompass,
} from "@/lib/weather/format";
import { buildOutdoorAdvice, type AdviceTone } from "@/lib/weather/outdoor-advice";
import { describeWeather } from "@/lib/weather/weather-code";
import { warningColorLabelNl } from "@/lib/warnings/format";
import type { WarningColor } from "@/lib/warnings/types";
import type { WeatherForecastResponse } from "@/lib/weather/types";

import { IconChevronRight } from "../icons/ChromeIcons";
import { WeatherConditionIcon } from "../icons/WeatherIcons";

type WeatherPeekBarProps = {
  placeName: string;
  forecast: WeatherForecastResponse;
  warningColor?: WarningColor | null;
  onExpand?: () => void;
};

type WeatherPeekStatusBarProps = {
  /** Chosen place, if any; without a place the prompt text is the label. */
  placeName?: string | null;
  /** Short status line, e.g. "Laden…" or "Verwachting niet beschikbaar". */
  statusLabel: string;
  onExpand: () => void;
};

/**
 * Peek bar for the states without a forecast (no place chosen yet, loading,
 * or a failed request). Keeps the bottom sheet expandable via a real button
 * so the details (including errors and the footer) stay reachable on mobile.
 */
export function WeatherPeekStatusBar({
  placeName,
  statusLabel,
  onExpand,
}: WeatherPeekStatusBarProps) {
  return (
    <button
      type="button"
      onClick={onExpand}
      className="focus-ring block w-full px-4 py-3 text-left transition-colors active:bg-[var(--background)]/60"
      aria-label={
        placeName
          ? `Weerdetails voor ${placeName} openen`
          : "Weerdetails openen"
      }
      data-testid="weather-peek-bar"
    >
      <span className="flex items-center justify-between gap-3">
        <span className="min-w-0 flex-1">
          {placeName ? (
            <>
              <span className="block truncate text-sm font-semibold leading-tight text-[var(--foreground)]">
                {placeName}
              </span>
              <span className="mt-0.5 block truncate text-xs text-[var(--muted)]">
                {statusLabel}
              </span>
            </>
          ) : (
            <span className="block text-sm text-[var(--muted)]">
              {statusLabel}
            </span>
          )}
        </span>
        <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-[var(--accent)]">
          <span>Details</span>
          <IconChevronRight className="h-3.5 w-3.5" />
        </span>
      </span>
    </button>
  );
}

const TONE_DOT_CLASS: Record<AdviceTone, string> = {
  positive: "bg-[var(--advice-positive)]",
  neutral: "bg-[var(--muted)]",
  caution: "bg-[var(--advice-caution)]",
  warning: "bg-[var(--advice-warning)]",
};

export function WeatherPeekBar({
  placeName,
  forecast,
  warningColor,
  onExpand,
}: WeatherPeekBarProps) {
  const { current } = forecast;
  const weather = describeWeather(current.weatherCode);
  const temp = formatIntegerNl(current.temperature2m);
  const showFeelsLike =
    current.apparentTemperature !== undefined &&
    Math.abs(Math.round(current.apparentTemperature) - Math.round(current.temperature2m)) >= 1;
  const feelsLikeLabel = showFeelsLike && current.apparentTemperature !== undefined
    ? formatTempIntegerNl(current.apparentTemperature)
    : null;
  const precip = formatMmNl(current.precipitation);
  const calm = isWindstil(current.windSpeed10m);
  const windLabel = calm
    ? "Windstil"
    : `${formatWindForceShortNl(current.windSpeed10m)} ${windDirectionToCompass(current.windDirection10m)}`;

  const advice = useMemo(() => buildOutdoorAdvice(forecast, "3h"), [forecast]);
  const primaryTone: AdviceTone = advice?.signals[0]?.tone ?? "neutral";

  const content = (
    <div className="flex w-full flex-col gap-2 px-4 pb-3 pt-1">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <p
            className="shrink-0 text-[2rem] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--foreground)]"
            data-testid="weather-peek-temp"
          >
            {temp}
            <span className="ml-0.5 text-lg font-medium text-[var(--muted)]">°</span>
          </p>
          <div className="min-w-0">
            <p
              className="flex items-center gap-1.5 text-sm font-semibold leading-tight text-[var(--foreground)]"
              data-testid="weather-peek-description"
            >
              <WeatherConditionIcon
                kind={weather.icon}
                isDay={current.isDay ?? true}
                className="h-4 w-4 shrink-0 text-[var(--accent)]"
              />
              <span className="truncate">{weather.label}</span>
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-[var(--muted)]">
              <span className="truncate">{placeName}</span>
              {feelsLikeLabel ? (
                <span
                  className="shrink-0 tabular-nums"
                  data-testid="weather-peek-feels-like"
                >
                  · voelt als {feelsLikeLabel}
                </span>
              ) : null}
              {warningColor ? (
                <span
                  className={`weather-warning-badge weather-warning-badge--${warningColor} shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold`}
                  data-testid="weather-peek-warning"
                >
                  {warningColorLabelNl(warningColor)}
                </span>
              ) : null}
            </p>
          </div>
        </div>

        <div
          className="flex shrink-0 items-center gap-3 text-right"
          data-testid="weather-peek-metrics"
        >
          <div>
            <p className="text-[10px] font-medium text-[var(--muted)]">Neerslag</p>
            <p className="font-mono text-xs font-semibold tabular-nums text-[var(--foreground)]">
              {precip}
            </p>
          </div>
          <div className="h-6 w-px bg-[var(--border)]" aria-hidden="true" />
          <div>
            <p className="text-[10px] font-medium text-[var(--muted)]">Wind</p>
            <p className="font-mono text-xs font-semibold tabular-nums text-[var(--foreground)]">
              {windLabel}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2.5 border-t border-[var(--border)] pt-2">
        <p
          className="flex min-w-0 flex-1 items-center gap-2 text-xs text-[var(--foreground)]"
          data-testid="weather-peek-advice"
        >
          {advice ? (
            <>
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${TONE_DOT_CLASS[primaryTone]}`}
                aria-hidden="true"
              />
              <span className="truncate font-medium">{advice.headlineNl}</span>
            </>
          ) : (
            <span className="truncate text-[var(--muted)]">
              Tik voor uurverwachting, UV en windroos
            </span>
          )}
        </p>

        <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-[var(--accent)]">
          <span>Details</span>
          <IconChevronRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </div>
  );

  if (onExpand) {
    return (
      <button
        type="button"
        onClick={onExpand}
        className="focus-ring block w-full text-left transition-colors active:bg-[var(--background)]/60"
        aria-label={`Weerdetails voor ${placeName} openen`}
        data-testid="weather-peek-bar"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="w-full" data-testid="weather-peek-bar">
      {content}
    </div>
  );
}
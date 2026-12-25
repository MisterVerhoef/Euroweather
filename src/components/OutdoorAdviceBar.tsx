"use client";

import { useMemo, useState } from "react";

import {
  buildOutdoorAdvice,
  type AdviceHorizon,
  type AdviceTone,
} from "@/lib/weather/outdoor-advice";
import type { WeatherForecastResponse } from "@/lib/weather/types";

type OutdoorAdviceBarProps = {
  forecast: Pick<WeatherForecastResponse, "current" | "hourly" | "uvIndex">;
  onJumpToForecast?: () => void;
};

const TONE_COLOR_CLASS: Record<AdviceTone, string> = {
  positive: "text-[var(--advice-positive)]",
  neutral: "text-[var(--foreground)]",
  caution: "text-[var(--advice-caution)]",
  warning: "text-[var(--advice-warning)]",
};

export function OutdoorAdviceBar({
  forecast,
  onJumpToForecast,
}: OutdoorAdviceBarProps) {
  const [horizon, setHorizon] = useState<AdviceHorizon>("3h");

  const summary = useMemo(
    () => buildOutdoorAdvice(forecast, horizon),
    [forecast, horizon],
  );

  if (!summary) {
    return null;
  }

  return (
    <section
      aria-labelledby="outdoor-advice-heading"
      className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5"
      data-testid="outdoor-advice-bar"
      data-horizon={horizon}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="outdoor-advice-heading"
          className="text-[15px] font-semibold tracking-tight text-[var(--foreground)]"
        >
          Kort overzicht
        </h2>

        <div
          className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--background)] p-0.5"
          role="group"
          aria-label="Tijdspanne weeradvies"
        >
          <button
            type="button"
            aria-pressed={horizon === "3h"}
            onClick={() => setHorizon("3h")}
            data-testid="advice-horizon-3h"
            className={`focus-ring whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              horizon === "3h"
                ? "bg-[var(--card)] text-[var(--foreground)] shadow-xs"
                : "text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            Komende 3 uur
          </button>
          <button
            type="button"
            aria-pressed={horizon === "today"}
            onClick={() => setHorizon("today")}
            data-testid="advice-horizon-today"
            className={`focus-ring whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              horizon === "today"
                ? "bg-[var(--card)] text-[var(--foreground)] shadow-xs"
                : "text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            Vandaag
          </button>
        </div>
      </div>

      <div className="mt-2.5">
        <p
          className="text-[15px] font-semibold leading-snug text-[var(--foreground)]"
          data-testid="outdoor-advice-headline"
        >
          {summary.headlineNl}
        </p>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <p
            className="text-xs tabular-nums text-[var(--muted)]"
            data-testid="outdoor-advice-subline"
          >
            {summary.sublineNl}
          </p>
          {onJumpToForecast ? (
            <button
              type="button"
              onClick={onJumpToForecast}
              className="focus-ring whitespace-nowrap text-xs font-medium text-[var(--accent)] underline-offset-2 hover:underline"
              data-testid="outdoor-advice-jump"
            >
              Bekijk per uur
            </button>
          ) : null}
        </div>
      </div>

      <ul
        className="mt-3 grid grid-cols-3 divide-x divide-[var(--border)] border-t border-[var(--border)] pt-3"
        data-testid="outdoor-advice-signals"
      >
        {summary.signals.map((signal) => (
          <li
            key={signal.key}
            className="flex min-w-0 flex-col gap-0.5 px-2.5 first:pl-0 last:pr-0"
            data-testid={`outdoor-signal-${signal.key}`}
            data-tone={signal.tone}
          >
            <span className="truncate text-[11px] font-medium text-[var(--muted)]">
              {signal.categoryNl}
            </span>
            <span
              className={`truncate text-sm font-semibold leading-tight ${TONE_COLOR_CLASS[signal.tone]}`}
            >
              {signal.statusNl}
            </span>
            <span className="text-[11px] leading-snug tabular-nums text-[var(--muted)]">
              {signal.detailNl}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

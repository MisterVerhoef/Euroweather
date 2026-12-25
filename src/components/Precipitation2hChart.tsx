"use client";

import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";

import { formatOneDecimalNl } from "@/lib/weather/format";
import {
  buildShortTermPrecipSeries,
  buildSmoothAreaPath,
  buildSmoothLinePath,
  precipBarColorForRate,
  precipRateIntensityLabelNl,
} from "@/lib/weather/precipitation-2h";
import type { WeatherForecastResponse } from "@/lib/weather/types";

type Precipitation2hChartProps = {
  forecast: Pick<WeatherForecastResponse, "precipitation2h" | "hourly">;
};

const WIDTH = 360;
const HEIGHT = 126;
const PAD = { top: 14, right: 12, bottom: 26, left: 32 };
const INNER_W = WIDTH - PAD.left - PAD.right;
const INNER_H = HEIGHT - PAD.top - PAD.bottom;
const BASELINE_Y = PAD.top + INNER_H;

function formatRateTick(value: number): string {
  return Number.isInteger(value) ? String(value) : formatOneDecimalNl(value);
}

export function Precipitation2hChart({ forecast }: Precipitation2hChartProps) {
  const gradientId = useId();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const series = useMemo(() => buildShortTermPrecipSeries(forecast), [forecast]);

  const geometry = useMemo(() => {
    if (!series) {
      return null;
    }
    const { points, yMaxMmH } = series;
    const step = points.length > 1 ? INNER_W / (points.length - 1) : INNER_W;
    const chartPoints = points.map((pt, index) => {
      const x = PAD.left + index * step;
      const ratio = Math.min(1, Math.max(0, pt.rateMmH / yMaxMmH));
      const y = BASELINE_Y - ratio * INNER_H;
      return { x, y, ...pt };
    });

    const linePath = buildSmoothLinePath(chartPoints, PAD.top, BASELINE_Y);
    const areaPath = buildSmoothAreaPath(chartPoints, PAD.top, BASELINE_Y);

    const tickIndices: number[] = [];
    const lastIdx = points.length - 1;
    if (points.length <= 3) {
      for (let i = 0; i < points.length; i++) tickIndices.push(i);
    } else if (points.length <= 5) {
      tickIndices.push(0, Math.floor(lastIdx / 2), lastIdx);
    } else {
      // 9 points -> show start, +30, +60, +90, +120 min (indices 0, 2, 4, 6, 8)
      const stride = Math.max(1, Math.round(lastIdx / 4));
      for (let i = 0; i <= lastIdx; i += stride) {
        tickIndices.push(i);
      }
      if (tickIndices[tickIndices.length - 1] !== lastIdx) {
        tickIndices.push(lastIdx);
      }
    }

    const midRate = yMaxMmH / 2;
    const yTicks = [
      { value: 0, y: BASELINE_Y },
      { value: midRate, y: PAD.top + INNER_H / 2 },
      { value: yMaxMmH, y: PAD.top },
    ];

    return {
      chartPoints,
      linePath,
      areaPath,
      tickIndices,
      yTicks,
    };
  }, [series]);

  if (!series || !geometry) {
    return null;
  }

  const clampedActive =
    activeIndex !== null && activeIndex >= 0 && activeIndex < geometry.chartPoints.length
      ? activeIndex
      : null;
  const activePoint = clampedActive !== null ? geometry.chartPoints[clampedActive] : null;
  const highlightColor = activePoint
    ? precipBarColorForRate(activePoint.rateMmH)
    : series.isDry
      ? "var(--muted)"
      : "var(--accent)";

  const updatePointerIndex = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const relX = ((event.clientX - rect.left) / rect.width) * WIDTH;
    const clampedX = Math.min(PAD.left + INNER_W, Math.max(PAD.left, relX));
    const ratio = (clampedX - PAD.left) / INNER_W;
    const idx = Math.round(ratio * (geometry.chartPoints.length - 1));
    setActiveIndex(Math.min(geometry.chartPoints.length - 1, Math.max(0, idx)));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const maxIdx = geometry.chartPoints.length - 1;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setActiveIndex((prev) => (prev === null ? 0 : Math.min(maxIdx, prev + 1)));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((prev) => (prev === null ? maxIdx : Math.max(0, prev - 1)));
    } else if (event.key === "Escape") {
      setActiveIndex(null);
    }
  };

  return (
    <section
      aria-labelledby="precip-2h-heading"
      className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5"
      data-testid="precip-2h-card"
      data-precip-state={series.isDry ? "dry" : "wet"}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h2
            id="precip-2h-heading"
            className="text-[15px] font-semibold tracking-tight text-[var(--foreground)]"
          >
            Neerslag · komende 2 uur
          </h2>
          <p
            className="mt-0.5 text-xs text-[var(--muted)]"
            data-testid="precip-2h-summary"
          >
            {series.summaryNl}
          </p>
        </div>

        <p
          className="font-mono text-[11px] tabular-nums text-[var(--muted)] whitespace-nowrap shrink-0"
          data-testid="precip-2h-readout"
          aria-live="polite"
        >
          {activePoint ? (
            <>
              <span className="font-semibold text-[var(--foreground)]">
                {activePoint.clock}
              </span>
              <span aria-hidden="true"> · </span>
              <span className={activePoint.rateMmH >= 0.05 ? "font-semibold text-[var(--accent)]" : ""}>
                {formatOneDecimalNl(activePoint.rateMmH)} mm/u
              </span>
            </>
          ) : (
            <>
              <span>{series.resolutionLabel}</span>
              <span aria-hidden="true"> · </span>
              <span>mm/u</span>
            </>
          )}
        </p>
      </div>

      <div
        className="focus-ring mt-3 rounded-lg"
        tabIndex={0}
        role="region"
        aria-label="Neerslaggrafiek voor de komende 2 uur. Gebruik pijltoetsen links en rechts om tijdstippen te bekijken."
        onKeyDown={handleKeyDown}
        onBlur={() => setActiveIndex(null)}
      >
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-auto w-full cursor-crosshair select-none touch-pan-y"
          data-testid="precip-2h-svg"
          onPointerMove={updatePointerIndex}
          onPointerDown={updatePointerIndex}
          onPointerLeave={() => setActiveIndex(null)}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.34" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.03" />
            </linearGradient>
          </defs>

          {/* Horizontal hairline gridlines & Y-axis scale */}
          {geometry.yTicks.map((tick) => (
            <g key={tick.value}>
              <line
                x1={PAD.left}
                x2={PAD.left + INNER_W}
                y1={tick.y}
                y2={tick.y}
                className="stroke-[var(--border)]"
                strokeWidth={tick.value === 0 ? 1 : 0.9}
                strokeDasharray={tick.value === 0 ? undefined : "3 4"}
              />
              <text
                x={PAD.left - 7}
                y={tick.y + 3.5}
                textAnchor="end"
                className="fill-[var(--muted)] font-mono text-[10px] tabular-nums"
              >
                {formatRateTick(tick.value)}
              </text>
            </g>
          ))}

          {/* Filled precipitation intensity area */}
          {!series.isDry ? (
            <path
              d={geometry.areaPath}
              fill={`url(#${gradientId})`}
              data-testid="precip-2h-area"
            />
          ) : null}

          {/* Primary curve */}
          <path
            d={geometry.linePath}
            fill="none"
            stroke={series.isDry ? "var(--muted)" : "var(--accent)"}
            strokeOpacity={series.isDry ? 0.5 : 1}
            strokeWidth={series.isDry ? 1.5 : 2.1}
            strokeLinejoin="round"
            strokeLinecap="round"
            data-testid="precip-2h-line"
          />

          {/* Subtle discrete slot markers when raining so 15-min cadence is legible */}
          {!series.isDry
            ? geometry.chartPoints.map((pt, idx) =>
                pt.rateMmH >= 0.05 ? (
                  <circle
                    key={pt.time}
                    cx={pt.x}
                    cy={pt.y}
                    r={idx === clampedActive ? 4 : 2.2}
                    fill={
                      idx === clampedActive
                        ? highlightColor
                        : "var(--card)"
                    }
                    stroke={
                      idx === clampedActive
                        ? highlightColor
                        : "var(--accent)"
                    }
                    strokeWidth={1.6}
                  />
                ) : null,
              )
            : null}

          {/* Peak callout when wet and not scrubbing */}
          {!series.isDry && activePoint === null ? (() => {
            const peak = geometry.chartPoints[series.peakIndex];
            if (!peak) return null;
            const anchor =
              peak.x > WIDTH - 64
                ? "end"
                : peak.x < PAD.left + 40
                  ? "start"
                  : "middle";
            return (
              <text
                x={peak.x}
                y={Math.max(PAD.top + 10, peak.y - 7)}
                textAnchor={anchor}
                className="fill-[var(--foreground)] font-mono text-[10px] font-semibold tabular-nums"
              >
                {formatOneDecimalNl(peak.rateMmH)} mm/u
              </text>
            );
          })() : null}

          {/* Interactive scrub crosshair */}
          {activePoint ? (
            <g data-testid="precip-2h-crosshair">
              <line
                x1={activePoint.x}
                x2={activePoint.x}
                y1={PAD.top}
                y2={BASELINE_Y}
                stroke="var(--foreground)"
                strokeOpacity={0.35}
                strokeWidth={1}
                strokeDasharray="2 3"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r={4.2}
                fill={highlightColor}
                stroke="var(--card)"
                strokeWidth={2}
              />
            </g>
          ) : null}

          {/* X-axis clock ticks */}
          {geometry.tickIndices.map((idx, pos) => {
            const pt = geometry.chartPoints[idx];
            if (!pt) return null;
            const anchor =
              pos === 0
                ? "start"
                : pos === geometry.tickIndices.length - 1
                  ? "end"
                  : "middle";
            return (
              <text
                key={pt.time}
                x={pt.x}
                y={HEIGHT - 7}
                textAnchor={anchor}
                className="fill-[var(--muted)] font-mono text-[10px] tabular-nums"
              >
                {pt.clock}
              </text>
            );
          })}
        </svg>
      </div>

      <p
        className="mt-1.5 flex min-h-[1rem] items-center justify-between gap-2 text-[11px] text-[var(--muted)]"
        data-testid="precip-2h-footer"
      >
        {activePoint ? (
          <>
            <span>{precipRateIntensityLabelNl(activePoint.rateMmH)}</span>
            <span className="font-mono tabular-nums">
              {formatOneDecimalNl(activePoint.precipitationMm)} mm{" "}
              {series.isQuarterHour ? "in 15 min" : "in 1 uur"}
            </span>
          </>
        ) : (
          <>
            <span>{series.isDry ? "Geen neerslag verwacht" : `Piek ${formatOneDecimalNl(series.peakRateMmH)} mm/u`}</span>
            <span className="font-mono tabular-nums">
              Totaal {formatOneDecimalNl(series.totalMm)} mm
            </span>
          </>
        )}
      </p>

      <table className="sr-only">
        <caption>Neerslagverwachting voor de komende 2 uur (tekstalternatief)</caption>
        <thead>
          <tr>
            <th scope="col">Tijd</th>
            <th scope="col">Intensiteit (mm/u)</th>
            <th scope="col">Hoeveelheid (mm)</th>
          </tr>
        </thead>
        <tbody>
          {series.points.map((pt) => (
            <tr key={pt.time}>
              <td>{pt.clock}</td>
              <td>{formatOneDecimalNl(pt.rateMmH)}</td>
              <td>{formatOneDecimalNl(pt.precipitationMm)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

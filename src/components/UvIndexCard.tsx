"use client";

import { useId } from "react";

import { formatOneDecimalNl } from "@/lib/weather/format";
import {
  UV_SCALE_MAX,
  classifyUvIndex,
  uvMarkerPercent,
  type UvIndexData,
} from "@/lib/weather/uv";

type UvIndexCardProps = {
  uvIndex?: UvIndexData | null;
};

const BAR_WIDTH = 360;
const BAR_HEIGHT = 36;
const TRACK_PAD_X = 7;
const TRACK_W = BAR_WIDTH - TRACK_PAD_X * 2;
const TRACK_Y = 9;
const TRACK_H = 6;
const TRACK_MID_Y = TRACK_Y + TRACK_H / 2;

const SCALE_TICKS = [
  { value: 0, label: "0", anchor: "start" as const },
  { value: 3, label: "3", anchor: "middle" as const },
  { value: 6, label: "6", anchor: "middle" as const },
  { value: 8, label: "8", anchor: "middle" as const },
  { value: 11, label: "11+", anchor: "end" as const },
];

function scaleX(uv: number): number {
  const pct = uvMarkerPercent(uv) / 100;
  return TRACK_PAD_X + pct * TRACK_W;
}

export function UvIndexCard({ uvIndex }: UvIndexCardProps) {
  const gradientId = useId();

  if (!uvIndex) {
    return null;
  }

  const band = classifyUvIndex(uvIndex.current);
  const currentX = scaleX(uvIndex.current);
  const showPeakMarker = uvIndex.maxToday - uvIndex.current >= 0.2;
  const peakX = scaleX(uvIndex.maxToday);
  const showClearSky =
    uvIndex.clearSky !== null && uvIndex.clearSky - uvIndex.current >= 0.5;
  const currentLabel = formatOneDecimalNl(uvIndex.current);
  const peakLabel = formatOneDecimalNl(uvIndex.maxToday);

  return (
    <section
      aria-labelledby="uv-index-heading"
      className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5"
      data-testid="uv-index-card"
      data-uv-level={band.level}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2
          id="uv-index-heading"
          className="text-[15px] font-semibold tracking-tight text-[var(--foreground)]"
        >
          UV-index
        </h2>
        <p className="font-mono text-[11px] text-[var(--muted)] whitespace-nowrap shrink-0">
          Zonkracht <span aria-hidden="true">·</span> CAMS
        </p>
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="flex items-baseline gap-2.5">
          <span
            className="font-mono text-3xl font-semibold leading-none tracking-tight tabular-nums text-[var(--foreground)]"
            data-testid="uv-index-value"
          >
            {currentLabel}
          </span>
          <span
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--foreground)]"
            data-testid="uv-index-label"
          >
            <svg
              className="h-2.5 w-2.5 shrink-0"
              viewBox="0 0 10 10"
              aria-hidden="true"
            >
              <circle cx="5" cy="5" r="5" fill={band.color} />
            </svg>
            {band.label}
          </span>
        </div>

        <div className="text-right">
          <p className="text-[11px] text-[var(--muted)]">Piek vandaag</p>
          <p
            className="font-mono text-xs font-semibold tabular-nums text-[var(--foreground)]"
            data-testid="uv-index-peak"
          >
            {peakLabel}
            {uvIndex.maxTime ? (
              <span className="font-normal text-[var(--muted)]">
                {" "}
                om {uvIndex.maxTime}
              </span>
            ) : null}
          </p>
          {showClearSky && uvIndex.clearSky !== null ? (
            <p
              className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--muted)]"
              data-testid="uv-index-clearsky"
            >
              Onbewolkt {formatOneDecimalNl(uvIndex.clearSky)}
            </p>
          ) : null}
        </div>
      </div>

      <div
        role="meter"
        aria-label="Huidige UV-index"
        aria-valuemin={0}
        aria-valuemax={UV_SCALE_MAX}
        aria-valuenow={Number(uvIndex.current.toFixed(1))}
        aria-valuetext={`${currentLabel}, ${band.label}`}
        className="mt-3"
        data-testid="uv-index-meter"
      >
        <svg
          viewBox={`0 0 ${BAR_WIDTH} ${BAR_HEIGHT}`}
          className="h-auto w-full select-none overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#2e9e6b" />
              <stop offset="27.3%" stopColor="#d9a300" />
              <stop offset="54.5%" stopColor="#e67317" />
              <stop offset="72.7%" stopColor="#d42b2b" />
              <stop offset="100%" stopColor="#8034b8" />
            </linearGradient>
          </defs>

          {/* Calibrated WHO / KNMI Zonkracht spectrum */}
          <rect
            x={TRACK_PAD_X}
            y={TRACK_Y}
            width={TRACK_W}
            height={TRACK_H}
            rx={TRACK_H / 2}
            fill={`url(#${gradientId})`}
          />

          {/* Subtle marker for today's forecast peak when higher than current */}
          {showPeakMarker ? (
            <line
              x1={peakX}
              x2={peakX}
              y1={TRACK_Y - 3}
              y2={TRACK_Y + TRACK_H + 3}
              stroke="var(--foreground)"
              strokeOpacity={0.55}
              strokeWidth={1.5}
              strokeLinecap="round"
              data-testid="uv-index-peak-marker"
            />
          ) : null}

          {/* Current UV precision marker thumb */}
          <circle
            cx={currentX}
            cy={TRACK_MID_Y}
            r={6}
            fill="var(--card)"
            stroke="var(--foreground)"
            strokeWidth={1.75}
            data-testid="uv-index-thumb"
          />
          <circle cx={currentX} cy={TRACK_MID_Y} r={2.6} fill={band.color} />

          {/* Threshold scale ticks aligned proportionally on 0..11+ */}
          {SCALE_TICKS.map((tick) => (
            <text
              key={tick.value}
              x={scaleX(tick.value)}
              y={BAR_HEIGHT - 3}
              textAnchor={tick.anchor}
              className="fill-[var(--muted)] font-mono text-[10px] tabular-nums"
            >
              {tick.label}
            </text>
          ))}
        </svg>
      </div>

      <p
        className="mt-2 text-xs leading-relaxed text-[var(--muted)]"
        data-testid="uv-index-advice"
      >
        {band.advice}
      </p>
    </section>
  );
}

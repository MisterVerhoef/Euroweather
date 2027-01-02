"use client";

import { useMemo, useState, type CSSProperties } from "react";

import {
  formatIntegerNl,
  isWindstil,
  windDirectionToCompass,
  windSpeedToBeaufort,
} from "@/lib/weather/format";
import type { WeatherForecastResponse } from "@/lib/weather/types";
import {
  WIND_FORCE_BANDS,
  WIND_SECTORS,
  buildWindRose,
  describeWindSectorPath,
  extractWindSamples,
  polarToCartesian,
  type WindForceBandKey,
  type WindRoseSector,
  type WindRoseWindow,
  type WindSectorCode,
} from "@/lib/weather/wind-rose";

type WindRoseCardProps = {
  forecast: WeatherForecastResponse;
  /** Controlled selected wind sector (shared with Forecast48h filtering). */
  selectedSector?: WindSectorCode | null;
  /** Callback when the user clicks/toggles a compass sector or resets it. */
  onSelectSector?: (sector: WindSectorCode | null) => void;
  /** Optional shortcut to scroll smoothly to the filtered forecast section. */
  onJumpToForecast?: () => void;
};

const SVG_SIZE = 260;
const CX = SVG_SIZE / 2;
const CY = SVG_SIZE / 2;
const HUB_RADIUS = 17;
const MAX_PETAL_RADIUS = 92;
const LABEL_RADIUS = 110;
const POINTER_RADIUS = 98;
const SECTOR_HALF_SWEEP = 18.5;

const BAND_COLOR_MAP: Record<WindForceBandKey, string> = {
  zwak: "var(--wind-band-light)",
  matig: "var(--wind-band-moderate)",
  krachtig: "var(--wind-band-strong)",
  hard: "var(--wind-band-gale)",
};

const WINDOW_OPTIONS: readonly {
  id: WindRoseWindow;
  label: string;
  unitSingular: string;
  unitPlural: string;
}[] = [
  { id: "24h", label: "24u", unitSingular: "uur", unitPlural: "uur" },
  { id: "48h", label: "48u", unitSingular: "uur", unitPlural: "uur" },
  { id: "daily", label: "Dagen", unitSingular: "dag", unitPlural: "dagen" },
];

function pctToRadius(pct: number, ringMaxPct: number): number {
  if (ringMaxPct <= 0 || pct <= 0) {
    return HUB_RADIUS;
  }
  const fraction = Math.min(1, pct / ringMaxPct);
  return HUB_RADIUS + fraction * (MAX_PETAL_RADIUS - HUB_RADIUS);
}

function highestBandColor(sector: WindRoseSector): string | null {
  for (let i = sector.bands.length - 1; i >= 0; i -= 1) {
    if (sector.bands[i].count > 0) {
      return BAND_COLOR_MAP[sector.bands[i].key];
    }
  }
  return null;
}

export function WindRoseCard({
  forecast,
  selectedSector,
  onSelectSector,
  onJumpToForecast,
}: WindRoseCardProps) {
  const hasDaily = (forecast.daily?.length ?? 0) > 0;
  const [windowKind, setWindowKind] = useState<WindRoseWindow>("48h");
  const [internalSelectedCode, setInternalSelectedCode] =
    useState<WindSectorCode | null>(null);
  const [hoveredCode, setHoveredCode] = useState<WindSectorCode | null>(null);

  const isControlled = selectedSector !== undefined;
  const selectedCode = isControlled ? selectedSector : internalSelectedCode;

  const updateSelectedCode = (next: WindSectorCode | null) => {
    if (!isControlled) {
      setInternalSelectedCode(next);
    }
    onSelectSector?.(next);
  };

  const effectiveWindow: WindRoseWindow =
    windowKind === "daily" && !hasDaily ? "48h" : windowKind;

  const summary = useMemo(() => {
    const samples = extractWindSamples(
      forecast.hourly,
      forecast.daily ?? [],
      effectiveWindow,
    );
    return buildWindRose(samples);
  }, [forecast.hourly, forecast.daily, effectiveWindow]);

  if (summary.totalCount === 0) {
    return null;
  }

  const activeWindowMeta =
    WINDOW_OPTIONS.find((opt) => opt.id === effectiveWindow) ?? WINDOW_OPTIONS[1];
  const inspectedCode: WindSectorCode | null =
    hoveredCode ?? selectedCode ?? summary.dominantSector?.code ?? null;
  const inspectedSector =
    summary.sectors.find((s) => s.code === inspectedCode) ??
    summary.dominantSector ??
    summary.sectors[0];
  const hasExplicitFocus = hoveredCode !== null || selectedCode !== null;

  const currentWindCalm = isWindstil(forecast.current.windSpeed10m);
  const currentBft = windSpeedToBeaufort(forecast.current.windSpeed10m);
  const currentCompass = windDirectionToCompass(forecast.current.windDirection10m);
  const currentKmh = formatIntegerNl(forecast.current.windSpeed10m);

  // Current wind indicator triangle on outer compass ring (points inward = wind FROM)
  const pointerTip = polarToCartesian(
    CX,
    CY,
    MAX_PETAL_RADIUS - 1,
    forecast.current.windDirection10m,
  );
  const pointerLeft = polarToCartesian(
    CX,
    CY,
    POINTER_RADIUS + 4,
    forecast.current.windDirection10m - 4.2,
  );
  const pointerRight = polarToCartesian(
    CX,
    CY,
    POINTER_RADIUS + 4,
    forecast.current.windDirection10m + 4.2,
  );

  const handleToggleSector = (code: WindSectorCode) => {
    updateSelectedCode(selectedCode === code ? null : code);
  };

  const unitLabel =
    summary.totalCount === 1
      ? activeWindowMeta.unitSingular
      : activeWindowMeta.unitPlural;

  return (
    <section
      aria-labelledby="wind-rose-heading"
      className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5"
      data-testid="wind-rose-card"
      data-window={effectiveWindow}
      data-selected-sector={selectedCode ?? ""}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="wind-rose-heading"
            className="text-[15px] font-semibold tracking-tight text-[var(--foreground)]"
          >
            Windroos
          </h2>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            {currentWindCalm ? (
              <span>Nu windstil</span>
            ) : (
              <span>
                Nu uit{" "}
                <strong className="font-semibold text-[var(--foreground)]">
                  {currentCompass}
                </strong>{" "}
                <span aria-hidden="true">·</span>{" "}
                <span className="font-mono tabular-nums">
                  Bft {currentBft} ({currentKmh} km/u)
                </span>
              </span>
            )}
          </p>
        </div>

        <div
          className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--background)] p-0.5"
          role="group"
          aria-label="Periode windroos"
        >
          {WINDOW_OPTIONS.filter((opt) => opt.id !== "daily" || hasDaily).map(
            (opt) => {
              const active = effectiveWindow === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setWindowKind(opt.id)}
                  data-testid={`wind-rose-window-${opt.id}`}
                  className={`focus-ring whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--card)] text-[var(--foreground)] shadow-xs"
                      : "text-[var(--muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            },
          )}
        </div>
      </div>

      {/* Top calibrated summary metrics (unboxed, tabular) */}
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
        <p className="text-[var(--muted)]" data-testid="wind-rose-dominant">
          {summary.dominantSector ? (
            <>
              Overheersend{" "}
              <span className="font-semibold text-[var(--foreground)]">
                {summary.dominantSector.nameNl} ({summary.dominantSector.code})
              </span>{" "}
              <span aria-hidden="true">·</span>{" "}
              <span className="font-mono tabular-nums text-[var(--foreground)]">
                {formatIntegerNl(summary.dominantSector.sharePct)}%
              </span>
            </>
          ) : (
            <span>Overwegend windstil</span>
          )}
        </p>
        <p
          className="font-mono tabular-nums text-[var(--muted)]"
          data-testid="wind-rose-peak"
        >
          Piek{" "}
          <span className="font-semibold text-[var(--foreground)]">
            Bft {summary.peakBeaufort}
          </span>{" "}
          ({formatIntegerNl(summary.peakKmh)} km/u
          {summary.peakDirection ? ` · ${summary.peakDirection}` : ""})
        </p>
      </div>

      {/* Interactive SVG Wind Rose */}
      <div className="mt-2 flex justify-center">
        <svg
          viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
          className="wind-rose-svg h-auto w-full max-w-[260px] select-none overflow-visible"
          role="group"
          aria-label={`Interactieve windroos over ${summary.totalCount} ${unitLabel}. ${
            summary.dominantSector
              ? `Overheersende richting ${summary.dominantSector.nameNl} (${formatIntegerNl(summary.dominantSector.sharePct)}%), piek Beaufort ${summary.peakBeaufort}.`
              : "Overwegend windstil."
          }`}
          data-testid="wind-rose-svg"
          onMouseLeave={() => setHoveredCode(null)}
        >
          {/* Calibrated concentric percentage rings */}
          {summary.ringStepsPct.map((pct, idx) => {
            const r = pctToRadius(pct, summary.ringMaxPct);
            const labelPos = polarToCartesian(CX, CY, r, 22.5);
            const isOuter = idx === summary.ringStepsPct.length - 1;
            return (
              <g key={pct}>
                <circle
                  cx={CX}
                  cy={CY}
                  r={r}
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth={isOuter ? 1.15 : 0.9}
                  strokeDasharray={isOuter ? undefined : "2.5 3"}
                />
                <text
                  x={labelPos.x + 2}
                  y={labelPos.y - 2}
                  className="fill-[var(--muted)] font-mono text-[9px] tabular-nums"
                  textAnchor="start"
                >
                  {pct}%
                </text>
              </g>
            );
          })}

          {/* 4 compass axes (N-Z, O-W, NO-ZW, NW-ZO) */}
          {[0, 45, 90, 135].map((deg) => {
            const p1 = polarToCartesian(CX, CY, HUB_RADIUS, deg);
            const p2 = polarToCartesian(CX, CY, MAX_PETAL_RADIUS, deg);
            const p3 = polarToCartesian(CX, CY, HUB_RADIUS, deg + 180);
            const p4 = polarToCartesian(CX, CY, MAX_PETAL_RADIUS, deg + 180);
            const isCardinal = deg % 90 === 0;
            return (
              <g key={deg}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="var(--border)"
                  strokeWidth={isCardinal ? 1 : 0.75}
                  strokeOpacity={isCardinal ? 0.95 : 0.6}
                />
                <line
                  x1={p3.x}
                  y1={p3.y}
                  x2={p4.x}
                  y2={p4.y}
                  stroke="var(--border)"
                  strokeWidth={isCardinal ? 1 : 0.75}
                  strokeOpacity={isCardinal ? 0.95 : 0.6}
                />
              </g>
            );
          })}

          {/* 8 interactive Beaufort-stacked sectors */}
          {summary.sectors.map((sector) => {
            const isInspected = inspectedSector?.code === sector.code;
            const isDimmed = hasExplicitFocus && !isInspected;
            const hitPath = describeWindSectorPath(
              CX,
              CY,
              HUB_RADIUS,
              MAX_PETAL_RADIUS,
              sector.centerDeg,
              21.5,
            );
            const outerPetalRadius = pctToRadius(
              sector.sharePct,
              summary.ringMaxPct,
            );
            const outlinePath =
              sector.count > 0
                ? describeWindSectorPath(
                    CX,
                    CY,
                    HUB_RADIUS,
                    outerPetalRadius,
                    sector.centerDeg,
                    SECTOR_HALF_SWEEP,
                  )
                : "";

            const isHovered = hoveredCode === sector.code;
            const isSelected = selectedCode === sector.code;
            const sectorGlowColor = highestBandColor(sector) ?? "var(--accent)";
            const sectorStyle = {
              "--sector-glow-color": sectorGlowColor,
            } as CSSProperties;
            const sectorAriaLabel =
              sector.count > 0
                ? `Filter verwachting op wind uit ${sector.nameNl} (${sector.code}): ${formatIntegerNl(sector.sharePct)}%, piek Bft ${sector.maxBeaufort}`
                : `Filter verwachting op wind uit ${sector.nameNl} (${sector.code}): geen wind in deze periode`;

            return (
              <g
                key={sector.code}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={sectorAriaLabel}
                className="wind-rose-sector"
                data-sector={sector.code}
                data-active={isInspected ? "true" : "false"}
                data-hovered={isHovered ? "true" : "false"}
                data-selected={isSelected ? "true" : "false"}
                data-dimmed={isDimmed ? "true" : "false"}
                data-testid={`wind-rose-petal-${sector.code}`}
                style={sectorStyle}
                onMouseEnter={() => setHoveredCode(sector.code)}
                onMouseLeave={() =>
                  setHoveredCode((prev) => (prev === sector.code ? null : prev))
                }
                onFocus={() => setHoveredCode(sector.code)}
                onBlur={() =>
                  setHoveredCode((prev) => (prev === sector.code ? null : prev))
                }
                onClick={() => handleToggleSector(sector.code)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    handleToggleSector(sector.code);
                  }
                }}
              >
                {/* Invisible full-sector hover/click hit target */}
                <path
                  d={hitPath}
                  fill="var(--accent)"
                  fillOpacity={
                    hasExplicitFocus && isInspected
                      ? 0.08
                      : 0
                  }
                  className="wind-rose-hit"
                />

                {/* Stacked Beaufort intensity bands */}
                {sector.bands.map((band) => {
                  if (band.count === 0) return null;
                  const innerR = pctToRadius(band.startPct, summary.ringMaxPct);
                  const outerR = pctToRadius(band.endPct, summary.ringMaxPct);
                  const d = describeWindSectorPath(
                    CX,
                    CY,
                    innerR,
                    outerR,
                    sector.centerDeg,
                    SECTOR_HALF_SWEEP,
                  );
                  return (
                    <path
                      key={band.key}
                      d={d}
                      fill={BAND_COLOR_MAP[band.key]}
                      stroke="var(--card)"
                      strokeWidth={1.1}
                      className="wind-rose-wedge"
                    />
                  );
                })}

                {/* Crisp focus outline on inspected petal */}
                {outlinePath && hasExplicitFocus && isInspected ? (
                  <path
                    d={outlinePath}
                    fill="none"
                    stroke="var(--foreground)"
                    strokeWidth={1.6}
                    strokeLinejoin="round"
                    pointerEvents="none"
                  />
                ) : null}
              </g>
            );
          })}

          {/* Current model wind direction indicator on outer compass ring */}
          {!currentWindCalm ? (
            <polygon
              points={`${pointerTip.x.toFixed(1)},${pointerTip.y.toFixed(1)} ${pointerLeft.x.toFixed(1)},${pointerLeft.y.toFixed(1)} ${pointerRight.x.toFixed(1)},${pointerRight.y.toFixed(1)}`}
              fill="var(--foreground)"
              stroke="var(--card)"
              strokeWidth={1.2}
              strokeLinejoin="round"
              data-testid="wind-rose-current-pointer"
            >
              <title>
                Huidige wind uit {currentCompass} · Bft {currentBft} ({currentKmh} km/u)
              </title>
            </polygon>
          ) : null}

          {/* Center compass hub displaying inspected direction & share */}
          <circle
            cx={CX}
            cy={CY}
            r={HUB_RADIUS}
            fill="var(--card)"
            stroke="var(--border)"
            strokeWidth={1.2}
          />
          <text
            x={CX}
            y={CY - 1.5}
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-[var(--foreground)] font-mono text-[10px] font-semibold"
          >
            {inspectedSector ? inspectedSector.code : "—"}
          </text>
          <text
            x={CX}
            y={CY + 8.5}
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-[var(--muted)] font-mono text-[8px] tabular-nums"
          >
            {inspectedSector
              ? `${formatIntegerNl(inspectedSector.sharePct)}%`
              : "0%"}
          </text>

          {/* 8 Dutch compass labels */}
          {WIND_SECTORS.map((sector) => {
            const pos = polarToCartesian(CX, CY, LABEL_RADIUS, sector.centerDeg);
            const isCardinal = sector.centerDeg % 90 === 0;
            const isActive = inspectedSector?.code === sector.code && hasExplicitFocus;
            return (
              <text
                key={sector.code}
                x={pos.x}
                y={pos.y}
                textAnchor="middle"
                dominantBaseline="central"
                className={`font-mono transition-colors ${
                  isActive
                    ? "fill-[var(--foreground)] text-[11px] font-bold"
                    : isCardinal
                      ? "fill-[var(--foreground)] text-[11px] font-semibold"
                      : "fill-[var(--muted)] text-[10px] font-medium"
                }`}
              >
                {sector.code}
              </text>
            );
          })}
        </svg>
      </div>

      {/* Interactive 8-direction compass strip for keyboard, touch & direct comparison */}
      <div
        className="mt-2 grid grid-cols-4 gap-1 sm:grid-cols-8"
        role="group"
        aria-label="Vergelijk windrichtingen"
      >
        {summary.sectors.map((sector) => {
          const isSelected = selectedCode === sector.code;
          const isInspected = inspectedSector?.code === sector.code;
          const barColor = highestBandColor(sector);
          const pctLabel = `${formatIntegerNl(sector.sharePct)}%`;
          return (
            <button
              key={sector.code}
              type="button"
              aria-pressed={isSelected}
              aria-label={
                sector.count > 0
                  ? `${sector.nameNl} (${sector.code}): ${pctLabel}, gemiddeld Bft ${sector.avgBeaufort}, piek Bft ${sector.maxBeaufort}`
                  : `${sector.nameNl} (${sector.code}): geen wind`
              }
              onClick={() => handleToggleSector(sector.code)}
              onMouseEnter={() => setHoveredCode(sector.code)}
              onMouseLeave={() => setHoveredCode(null)}
              onFocus={() => setHoveredCode(sector.code)}
              onBlur={() => setHoveredCode(null)}
              data-testid={`wind-rose-sector-btn-${sector.code}`}
              className={`focus-ring relative flex min-h-10 flex-col items-center justify-center rounded-md border px-1 py-1 text-center transition-colors ${
                isSelected
                  ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--foreground)]"
                  : isInspected && hasExplicitFocus
                    ? "border-[var(--foreground)]/40 bg-[var(--background)] text-[var(--foreground)]"
                    : "border-[var(--border)] bg-[var(--background)]/50 text-[var(--muted)] hover:border-[var(--foreground)]/30 hover:text-[var(--foreground)]"
              }`}
            >
              <span className="font-mono text-[11px] font-semibold leading-tight text-[var(--foreground)]">
                {sector.code}
              </span>
              <span className="font-mono text-[10px] leading-tight tabular-nums">
                {sector.count > 0 ? pctLabel : "—"}
              </span>
              <span
                aria-hidden="true"
                className="mt-0.5 h-0.5 w-5 rounded-full"
                style={{
                  backgroundColor: barColor ?? "transparent",
                  opacity: sector.count > 0 ? 1 : 0,
                }}
              />
            </button>
          );
        })}
      </div>

      {/* Selected / Hovered / Dominant Sector Inspection Readout */}
      {inspectedSector ? (
        <div
          className="mt-3 border-t border-[var(--border)]/70 pt-3"
          data-testid="wind-rose-detail"
          data-sector={inspectedSector.code}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-2">
              <p className="text-sm font-semibold text-[var(--foreground)]">
                {inspectedSector.nameNl} ({inspectedSector.code})
              </p>
              {selectedCode ? (
                <>
                  {onJumpToForecast ? (
                    <button
                      type="button"
                      onClick={onJumpToForecast}
                      className="focus-ring whitespace-nowrap text-[11px] font-medium text-[var(--accent)] underline-offset-2 hover:underline"
                      data-testid="wind-rose-jump-forecast"
                    >
                      Bekijk in verwachting
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => updateSelectedCode(null)}
                    className="focus-ring whitespace-nowrap text-[11px] font-medium text-[var(--muted)] underline-offset-2 hover:text-[var(--foreground)] hover:underline"
                    data-testid="wind-rose-clear-selection"
                  >
                    Reset
                  </button>
                </>
              ) : null}
            </div>
            <p className="font-mono text-xs tabular-nums text-[var(--muted)]">
              {inspectedSector.count} van {summary.totalCount} {unitLabel}{" "}
              <span aria-hidden="true">·</span>{" "}
              <span className="font-semibold text-[var(--foreground)]">
                {formatIntegerNl(inspectedSector.sharePct)}%
              </span>
            </p>
          </div>

          {inspectedSector.count > 0 ? (
            <>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs text-[var(--muted)]">
                <span>
                  Gem.{" "}
                  <strong className="font-mono font-semibold tabular-nums text-[var(--foreground)]">
                    {formatIntegerNl(inspectedSector.avgKmh)} km/u
                  </strong>{" "}
                  (Bft {inspectedSector.avgBeaufort})
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Piek{" "}
                  <strong className="font-mono font-semibold tabular-nums text-[var(--foreground)]">
                    {formatIntegerNl(inspectedSector.maxKmh)} km/u
                  </strong>{" "}
                  (Bft {inspectedSector.maxBeaufort}, {inspectedSector.maxBeaufortLabel})
                </span>
              </div>

              {/* Stacked mini Beaufort force proportion bar for this sector */}
              <div
                className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--background)]"
                aria-hidden="true"
              >
                {inspectedSector.bands.map((band) => {
                  if (band.count === 0) return null;
                  const widthPct = (band.count / inspectedSector.count) * 100;
                  return (
                    <span
                      key={band.key}
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: BAND_COLOR_MAP[band.key],
                      }}
                    />
                  );
                })}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] tabular-nums text-[var(--muted)]">
                {inspectedSector.bands
                  .filter((band) => band.count > 0)
                  .map((band) => {
                    const meta = WIND_FORCE_BANDS.find((b) => b.key === band.key)!;
                    return (
                      <span key={band.key} className="inline-flex items-center gap-1">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-[2px]"
                          style={{ backgroundColor: BAND_COLOR_MAP[band.key] }}
                        />
                        {meta.shortLabel}: {band.count}
                      </span>
                    );
                  })}
              </div>
            </>
          ) : (
            <p className="mt-1 text-xs text-[var(--muted)]">
              Geen wind uit {inspectedSector.nameNl.toLowerCase()} in deze periode.
            </p>
          )}
        </div>
      ) : null}

      {/* Calibrated Beaufort legend (non-hue-only, clean unboxed text) */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[var(--border)]/60 pt-2.5 text-[11px] text-[var(--muted)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {WIND_FORCE_BANDS.map((band) => (
            <span key={band.key} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-[2px]"
                style={{ backgroundColor: band.color }}
              />
              <span className="font-mono">{band.bftRange}</span>
              <span>{band.label}</span>
            </span>
          ))}
        </div>
        {summary.calmCount > 0 ? (
          <span className="font-mono tabular-nums whitespace-nowrap">
            Windstil: {summary.calmCount} {unitLabel}
          </span>
        ) : null}
      </div>
    </section>
  );
}

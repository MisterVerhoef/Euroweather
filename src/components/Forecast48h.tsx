import { useMemo, useState, type CSSProperties } from "react";

import {
  filterForecastThreeHourSlots,
  floorToLocalHour,
  formatHourlyClock,
  groupHourlyByDay,
  hourlyFromPreviousHour,
  takeNextHours,
} from "@/lib/weather/hourly";
import {
  formatForecastDayNl,
  formatWindForceNl,
  formatWindForceShortNl,
  isWindstil,
  formatIntegerNl,
  formatMmNl,
  formatPercentNl,
  formatTempIntegerNl,
  windDirectionToCompass,
  windSpeedToBeaufort,
} from "@/lib/weather/format";
import { formatEnsembleSpreadLineNl, ENSEMBLE_SPREAD_LABEL_NL } from "@/lib/ensemble/format";
import { reconcileEnsembleDay } from "@/lib/ensemble/reconcile";
import type { EnsembleDaySpread } from "@/lib/ensemble/types";
import {
  MODEL_SWITCH_LABEL_NL,
  dailyFromStart,
  dailyStartDateFromSwitch,
  hourlyBeforeDailyStart,
} from "@/lib/weather/seamless";
import type {
  DailyForecast,
  WeatherConditions,
  WeatherForecastResponse,
} from "@/lib/weather/types";
import {
  forecastIconDelayMs,
  forecastIconEntranceKey,
  forecastIconMotionVariant,
} from "@/lib/weather/forecast-motion";
import {
  describeWeather,
  resolveDailyWeatherCode,
  weatherCodeForFrost,
  weatherGlyphFor,
  type WeatherIconKind,
} from "@/lib/weather/weather-code";
import {
  beaufortToWindBand,
  type WindForceBandKey,
  type WindSectorCode,
} from "@/lib/weather/wind-rose";
import {
  computeForecastSectorStats,
  dayMatchesWindSector,
  hourMatchesWindSector,
  type ForecastSectorStats,
  type ForecastWindFilterMode,
} from "@/lib/weather/wind-sector-filter";

import { ForecastChart } from "./ForecastChart";
import { WeatherConditionIcon } from "./icons/WeatherIcons";

const BAND_COLOR_VAR: Record<WindForceBandKey, string> = {
  zwak: "var(--wind-band-light)",
  matig: "var(--wind-band-moderate)",
  krachtig: "var(--wind-band-strong)",
  hard: "var(--wind-band-gale)",
};

function windBandColorForSpeed(speedKmh: number): string {
  const band = beaufortToWindBand(windSpeedToBeaufort(speedKmh));
  return band ? BAND_COLOR_VAR[band] : "var(--accent)";
}

function ForecastConditionIcon({
  kind,
  isDay = true,
  rowIndex,
  slotId,
}: {
  kind: WeatherIconKind;
  isDay?: boolean;
  rowIndex: number;
  slotId: string;
}) {
  const glyph = weatherGlyphFor(kind, isDay);
  const delayMs = forecastIconDelayMs(rowIndex);
  const motionVariant = forecastIconMotionVariant(kind);
  const style = {
    "--forecast-icon-delay": `${delayMs}ms`,
  } as CSSProperties;

  return (
    <span
      key={forecastIconEntranceKey(slotId, glyph)}
      className="forecast-icon-enter"
      data-testid="forecast-icon-enter"
      data-motion-variant={motionVariant}
      data-stagger-index={rowIndex}
      style={style}
    >
      <span className="forecast-icon-lift">
        <WeatherConditionIcon
          kind={kind}
          isDay={isDay}
          className="text-[var(--accent)]"
        />
      </span>
    </span>
  );
}

type Forecast48hProps = {
  forecast: WeatherForecastResponse;
  /** Narrow side panel: 3-hourly table + toggle, no horizontal card strip. */
  layout?: "default" | "panel";
  /** Active wind sector clicked in WindRoseCard to filter & highlight forecast stats. */
  selectedWindSector?: WindSectorCode | null;
  /** Callback to clear the active wind sector filter. */
  onClearWindSector?: () => void;
};

const OPEN_METEO_KNMI_URL = "https://open-meteo.com/en/docs/knmi-api";
const KNMI_DATASET_URL =
  "https://dataplatform.knmi.nl/dataset/harmonie-arome-cy43-p1-1-0";
const ECMWF_HOME_URL = "https://www.ecmwf.int";
const OPEN_METEO_ENSEMBLE_URL = "https://open-meteo.com/en/docs/ensemble-api";

export function Forecast48h({
  forecast,
  layout = "default",
  selectedWindSector = null,
  onClearWindSector,
}: Forecast48hProps) {
  const dailyStart = forecast.modelSwitchAt
    ? dailyStartDateFromSwitch(forecast.modelSwitchAt)
    : null;
  const currentTime = forecast.current.time;
  const hourly = forecast.hourly;
  const slice = useMemo(() => {
    const fromPrevHour = hourlyFromPreviousHour(hourly, currentTime, 1);
    return dailyStart
      ? hourlyBeforeDailyStart(fromPrevHour, dailyStart)
      : takeNextHours(fromPrevHour);
  }, [hourly, currentTime, dailyStart]);
  const dailyRows = useMemo(
    () => (dailyStart ? dailyFromStart(forecast.daily ?? [], dailyStart) : []),
    [forecast.daily, dailyStart],
  );
  const currentHourIso = floorToLocalHour(currentTime) ?? currentTime;
  const [showAllHours, setShowAllHours] = useState(false);
  const [showAllDays, setShowAllDays] = useState(false);
  const [windFilterMode, setWindFilterMode] =
    useState<ForecastWindFilterMode>("filter");

  const sectorStats = useMemo(
    () =>
      selectedWindSector
        ? computeForecastSectorStats(slice, dailyRows, selectedWindSector)
        : null,
    [slice, dailyRows, selectedWindSector],
  );

  const isSectorFiltering = Boolean(
    selectedWindSector && windFilterMode === "filter",
  );

  const tableHours = useMemo(() => {
    if (selectedWindSector && isSectorFiltering) {
      return slice.filter((hour) =>
        hourMatchesWindSector(hour, selectedWindSector),
      );
    }
    return showAllHours ? slice : filterForecastThreeHourSlots(slice);
  }, [showAllHours, slice, selectedWindSector, isSectorFiltering]);

  const visibleDailyRows = useMemo(() => {
    if (selectedWindSector && isSectorFiltering) {
      return dailyRows.filter((day) =>
        dayMatchesWindSector(day, selectedWindSector),
      );
    }
    return dailyRows;
  }, [dailyRows, selectedWindSector, isSectorFiltering]);

  const mobileHours = useMemo(() => {
    if (selectedWindSector && isSectorFiltering) {
      return slice.filter((hour) =>
        hourMatchesWindSector(hour, selectedWindSector),
      );
    }
    return slice;
  }, [slice, selectedWindSector, isSectorFiltering]);

  const dayGroups = useMemo(
    () => groupHourlyByDay(tableHours),
    [tableHours],
  );

  const ensembleByDate = useMemo(() => {
    const ensemble = forecast.ensemble;
    if (!ensemble || ensemble.status !== "ok") {
      return new Map<string, EnsembleDaySpread>();
    }
    return new Map(ensemble.days.map((day) => [day.date, day]));
  }, [forecast.ensemble]);

  const compact = layout === "panel" || dailyRows.length > 0;

  if (slice.length === 0 && dailyRows.length === 0) {
    return null;
  }

  const DEFAULT_VISIBLE_DAYS = 5;
  const hasCollapsedDays =
    !isSectorFiltering && visibleDailyRows.length > DEFAULT_VISIBLE_DAYS;
  const displayedDailyRows =
    hasCollapsedDays && !showAllDays
      ? visibleDailyRows.slice(0, DEFAULT_VISIBLE_DAYS)
      : visibleDailyRows;

  return (
    <section
      aria-labelledby="forecast-48h-heading"
      className={`rounded-xl border border-[var(--border)] bg-[var(--card)] ${layout === "panel" ? "p-5" : "p-5 sm:p-6"}`}
      data-testid="forecast-48h"
      data-wind-sector-filter={selectedWindSector ?? ""}
      data-wind-filter-mode={selectedWindSector ? windFilterMode : ""}
    >
      <h2 id="forecast-48h-heading" data-testid="forecast-48h-heading" className="text-[15px] font-semibold tracking-tight text-[var(--foreground)]">
        Verwachting
      </h2>

      {sectorStats ? (
        <ForecastSectorStatsPanel
          stats={sectorStats}
          mode={windFilterMode}
          onChangeMode={setWindFilterMode}
          onClear={onClearWindSector}
        />
      ) : null}

      {slice.length > 0 ? (
        <div className="mt-4">
          <ForecastChart
            hourly={slice}
            selectedWindSector={selectedWindSector}
          />
        </div>
      ) : null}

      {compact ? null : (
        <ForecastMobile
          hourly={mobileHours}
          selectedWindSector={selectedWindSector}
          filterMode={windFilterMode}
        />
      )}
      <ForecastDesktopTable
        dayGroups={dayGroups}
        dailyRows={displayedDailyRows}
        totalDailyCount={visibleDailyRows.length}
        hasCollapsedDays={hasCollapsedDays}
        showAllDays={showAllDays}
        onToggleDays={() => setShowAllDays((v) => !v)}
        ensembleByDate={ensembleByDate}
        currentHourIso={currentHourIso}
        showAllHours={showAllHours}
        onToggle={() => setShowAllHours((v) => !v)}
        rowCount={tableHours.length}
        totalHours={slice.length}
        panelLayout={compact}
        selectedWindSector={selectedWindSector}
        sectorStats={sectorStats}
        windFilterMode={windFilterMode}
        onClearWindSector={onClearWindSector}
      />
    </section>
  );
}

function ForecastSectorStatsPanel({
  stats,
  mode,
  onChangeMode,
  onClear,
}: {
  stats: ForecastSectorStats;
  mode: ForecastWindFilterMode;
  onChangeMode: (mode: ForecastWindFilterMode) => void;
  onClear?: () => void;
}) {
  const accentColor = stats.dominantBand
    ? BAND_COLOR_VAR[stats.dominantBand]
    : "var(--accent)";

  return (
    <div
      className="forecast-sector-stats mt-3 rounded-lg border border-[var(--border)] bg-[var(--background)]/70 p-3"
      data-testid="forecast-wind-sector-stats"
      data-sector={stats.code}
      style={{ "--sector-accent": accentColor } as CSSProperties}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
            style={{ backgroundColor: accentColor }}
          />
          <p className="text-sm font-semibold text-[var(--foreground)]">
            Wind uit {stats.nameNl} ({stats.code})
          </p>
          <span className="font-mono text-xs tabular-nums text-[var(--muted)]">
            {stats.matchingHoursCount} van {stats.totalHoursCount} uren (
            {formatIntegerNl(stats.hourlySharePct)}%)
            {stats.matchingDaysCount > 0
              ? ` · ${stats.matchingDaysCount} ${stats.matchingDaysCount === 1 ? "dag" : "dagen"}`
              : ""}
          </span>
        </div>

        {onClear ? (
          <button
            type="button"
            onClick={onClear}
            className="focus-ring whitespace-nowrap text-xs font-medium text-[var(--accent)] underline-offset-2 hover:underline"
            data-testid="forecast-wind-filter-clear"
          >
            Wis filter
          </button>
        ) : null}
      </div>

      {stats.totalMatchesCount > 0 ? (
        <>
          <div
            className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-[var(--muted)]"
            data-testid="forecast-wind-sector-metrics"
          >
            <span>
              Gem.{" "}
              <strong className="font-mono font-semibold tabular-nums text-[var(--foreground)]">
                {formatIntegerNl(stats.avgSpeedKmh)} km/u
              </strong>{" "}
              <span className="font-mono tabular-nums">(Bft {stats.avgBeaufort})</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Piek{" "}
              <strong className="font-mono font-semibold tabular-nums text-[var(--foreground)]">
                {formatIntegerNl(stats.maxSpeedKmh)} km/u
              </strong>{" "}
              <span className="font-mono tabular-nums">
                (Bft {stats.maxBeaufort}
                {stats.peakLabel ? ` · ${stats.peakLabel}` : ""})
              </span>
            </span>
            {stats.avgTempC !== null ? (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Gem.{" "}
                  <strong className="font-mono font-semibold tabular-nums text-[var(--foreground)]">
                    {formatIntegerNl(stats.avgTempC)}°
                  </strong>
                </span>
              </>
            ) : null}
            {stats.precipHoursCount > 0 ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Neerslag: {stats.precipHoursCount}{" "}
                  {stats.precipHoursCount === 1 ? "uur" : "uren"}
                </span>
              </>
            ) : null}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)]/60 pt-2">
            <span className="text-[11px] text-[var(--muted)]">
              Weergave in tabel
            </span>
            <div
              className="inline-flex items-center rounded-md border border-[var(--border)] bg-[var(--card)] p-0.5"
              role="group"
              aria-label="Weergavemodus windfilter"
            >
              <button
                type="button"
                aria-pressed={mode === "filter"}
                onClick={() => onChangeMode("filter")}
                data-testid="forecast-wind-mode-filter"
                className={`focus-ring whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium transition-colors ${
                  mode === "filter"
                    ? "bg-[var(--accent)] text-[var(--card)]"
                    : "text-[var(--muted)] hover:text-[var(--foreground)]"
                }`}
              >
                Gefilterd
              </button>
              <button
                type="button"
                aria-pressed={mode === "highlight"}
                onClick={() => onChangeMode("highlight")}
                data-testid="forecast-wind-mode-highlight"
                className={`focus-ring whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium transition-colors ${
                  mode === "highlight"
                    ? "bg-[var(--accent)] text-[var(--card)]"
                    : "text-[var(--muted)] hover:text-[var(--foreground)]"
                }`}
              >
                Markeer alle
              </button>
            </div>
          </div>
        </>
      ) : (
        <p className="mt-1.5 text-xs text-[var(--muted)]">
          Geen uren of dagen met wind uit {stats.nameNl.toLowerCase()} in deze verwachting.
        </p>
      )}
    </div>
  );
}

function ForecastSourceLine() {
  return (
    <p className="mt-4 text-xs text-[var(--muted)]" data-testid="forecast-source">
      <a
        href={OPEN_METEO_KNMI_URL}
        className="text-[var(--accent)] underline-offset-2 hover:underline"
        rel="noopener noreferrer"
        target="_blank"
      >
        Open-Meteo
      </a>
      {" · "}
      <a
        href={KNMI_DATASET_URL}
        className="text-[var(--accent)] underline-offset-2 hover:underline"
        rel="noopener noreferrer"
        target="_blank"
      >
        KNMI
      </a>
      {" · "}
      <a
        href={ECMWF_HOME_URL}
        className="text-[var(--accent)] underline-offset-2 hover:underline"
        rel="noopener noreferrer"
        target="_blank"
      >
        ECMWF
      </a>
      {" · "}
      <a
        href={OPEN_METEO_ENSEMBLE_URL}
        className="text-[var(--accent)] underline-offset-2 hover:underline"
        rel="noopener noreferrer"
        target="_blank"
      >
        ensemble
      </a>
    </p>
  );
}

function ForecastMobile({
  hourly,
  selectedWindSector,
  filterMode,
}: {
  hourly: WeatherConditions[];
  selectedWindSector: WindSectorCode | null;
  filterMode: ForecastWindFilterMode;
}) {
  const dayGroups = useMemo(() => groupHourlyByDay(hourly), [hourly]);
  if (hourly.length === 0) {
    return null;
  }
  return (
    <div className="mt-6 md:hidden" data-testid="forecast-mobile">
      <MotionStrip
        dayGroups={dayGroups}
        selectedWindSector={selectedWindSector}
        filterMode={filterMode}
      />
    </div>
  );
}

function MotionStrip({
  dayGroups,
  selectedWindSector,
  filterMode,
}: {
  dayGroups: ReturnType<typeof groupHourlyByDay>;
  selectedWindSector: WindSectorCode | null;
  filterMode: ForecastWindFilterMode;
}) {
  const flatHours = dayGroups.flatMap((group) => group.hours);
  return (
    <div
      className="focus-ring -mx-1 flex gap-2 overflow-x-auto pb-2 snap-x snap-mandatory"
      tabIndex={0}
      role="region"
      aria-label="Uurlijkse verwachting, horizontaal scrollen"
    >
      {flatHours.map((hour, rowIndex) => {
        const isMatch = selectedWindSector
          ? hourMatchesWindSector(hour, selectedWindSector)
          : false;
        const isDimmed = Boolean(
          selectedWindSector && filterMode === "highlight" && !isMatch,
        );
        return (
          <HourCard
            key={hour.time}
            hour={hour}
            rowIndex={rowIndex}
            compact
            isSectorMatch={isMatch}
            isSectorDimmed={isDimmed}
          />
        );
      })}
    </div>
  );
}

function ForecastDesktopTable({
  dayGroups,
  dailyRows,
  totalDailyCount,
  hasCollapsedDays,
  showAllDays,
  onToggleDays,
  ensembleByDate,
  currentHourIso,
  showAllHours,
  onToggle,
  rowCount,
  totalHours,
  panelLayout,
  selectedWindSector,
  sectorStats,
  windFilterMode,
  onClearWindSector,
}: {
  dayGroups: ReturnType<typeof groupHourlyByDay>;
  dailyRows: DailyForecast[];
  totalDailyCount: number;
  hasCollapsedDays: boolean;
  showAllDays: boolean;
  onToggleDays: () => void;
  ensembleByDate: Map<string, EnsembleDaySpread>;
  currentHourIso: string;
  showAllHours: boolean;
  onToggle: () => void;
  rowCount: number;
  totalHours: number;
  panelLayout?: boolean;
  selectedWindSector: WindSectorCode | null;
  sectorStats: ForecastSectorStats | null;
  windFilterMode: ForecastWindFilterMode;
  onClearWindSector?: () => void;
}) {
  const hasSpread = dailyRows.some((day) => ensembleByDate.has(day.date));
  const isFiltered = Boolean(selectedWindSector && windFilterMode === "filter");
  const isEmptyFiltered =
    isFiltered && dayGroups.length === 0 && dailyRows.length === 0;
  const groupStartOffsets = useMemo(() => {
    const offsets: number[] = [];
    let running = 0;
    for (const group of dayGroups) {
      offsets.push(running);
      running += group.hours.length;
    }
    return offsets;
  }, [dayGroups]);
  const wrapClass = panelLayout
    ? "mt-6 overflow-x-auto"
    : "mt-6 hidden overflow-x-auto md:block";

  return (
    <div className={wrapClass} data-testid="forecast-table-wrap">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[var(--muted)]" data-testid="forecast-table-summary">
          {isFiltered && sectorStats
            ? `${formatIntegerNl(rowCount)} van ${formatIntegerNl(totalHours)} uren met wind uit ${sectorStats.nameNl} (${sectorStats.code})`
            : showAllHours
              ? `Alle ${formatIntegerNl(totalHours)} uren`
              : `Elke 3 uur (${formatIntegerNl(rowCount)} regels)`}
        </p>
        {!isFiltered ? (
          <button
            type="button"
            className="focus-ring rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm font-medium"
            aria-expanded={showAllHours}
            data-testid="forecast-hour-toggle"
            onClick={onToggle}
          >
            {showAllHours ? "Toon minder uren" : "Toon alle uren"}
          </button>
        ) : null}
      </div>

      {isEmptyFiltered && sectorStats ? (
        <div
          className="rounded-lg border border-[var(--border)] bg-[var(--background)]/50 px-4 py-5 text-center"
          data-testid="forecast-wind-filter-empty"
        >
          <p className="text-sm text-[var(--muted)]">
            Geen uren of dagen met wind uit{" "}
            <strong className="font-semibold text-[var(--foreground)]">
              {sectorStats.nameNl} ({sectorStats.code})
            </strong>{" "}
            gevonden.
          </p>
          {onClearWindSector ? (
            <button
              type="button"
              onClick={onClearWindSector}
              className="focus-ring mt-3 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:border-[var(--accent)]"
              data-testid="forecast-wind-filter-empty-reset"
            >
              Toon volledige verwachting
            </button>
          ) : null}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table
            className={`w-full border-collapse text-left text-sm ${panelLayout ? "forecast-table--panel" : "min-w-[640px]"}`}
            data-testid="forecast-table"
            data-layout={panelLayout ? "panel" : "default"}
          >
            <caption className="sr-only">
              Verwachting per uur en per dag
            </caption>
            {panelLayout ? (
              <colgroup>
                <col className="w-[16%]" />
                <col className="w-[11%]" />
                <col className="w-[13%]" />
                <col className="w-[22%]" />
                <col className="w-[20%]" />
                <col className="w-[18%]" />
              </colgroup>
            ) : null}
            <thead>
              <tr className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
                {panelLayout ? (
                  <>
                    <th scope="col" className="py-2 font-medium">
                      Tijd
                    </th>
                    <th scope="col" className="py-2 font-medium">
                      <span className="sr-only">Weer</span>
                    </th>
                    <th scope="col" className="py-2 font-medium">
                      Temp.
                    </th>
                    <th scope="col" className="forecast-precip-col py-2 font-medium">
                      Neerslag
                    </th>
                    <th scope="col" className="py-2 font-medium">
                      Wind
                    </th>
                    <th scope="col" className="forecast-cloud-col py-2 font-medium">
                      Wolk
                    </th>
                  </>
                ) : (
                  <>
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Tijd
                    </th>
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Weer
                    </th>
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Temp.
                    </th>
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Neerslag
                    </th>
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Wind
                    </th>
                    <th scope="col" className="forecast-cloud-col py-2 font-medium">
                      Bewolking
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {dayGroups.map((group, groupIndex) => (
                <DayTableSection
                  key={group.dayKey}
                  group={group}
                  startIndex={groupStartOffsets[groupIndex] ?? 0}
                  currentHourIso={currentHourIso}
                  panelLayout={panelLayout}
                  selectedWindSector={selectedWindSector}
                  windFilterMode={windFilterMode}
                />
              ))}
              {dailyRows.length > 0 ? (
                <>
                  <tr data-testid="forecast-model-switch">
                    <td
                      colSpan={6}
                      className="bg-[var(--background)]/80 px-2 py-3 text-left text-sm text-[var(--muted)]"
                    >
                      {MODEL_SWITCH_LABEL_NL}
                    </td>
                  </tr>
                  {hasSpread ? (
                    <tr data-testid="forecast-ensemble-label">
                      <td
                        colSpan={6}
                        className="bg-[var(--background)]/60 px-2 pb-3 pt-0 text-left text-xs text-[var(--muted)]"
                      >
                        {ENSEMBLE_SPREAD_LABEL_NL}
                      </td>
                    </tr>
                  ) : null}
                  {dailyRows.map((day, dayIndex) => {
                    const isSectorMatch = selectedWindSector
                      ? dayMatchesWindSector(day, selectedWindSector)
                      : false;
                    const isSectorDimmed = Boolean(
                      selectedWindSector &&
                        windFilterMode === "highlight" &&
                        !isSectorMatch,
                    );
                    return (
                      <DailyTableRow
                        key={day.date}
                        day={day}
                        rowIndex={rowCount + dayIndex}
                        spread={ensembleByDate.get(day.date)}
                        panelLayout={panelLayout}
                        isSectorMatch={isSectorMatch}
                        isSectorDimmed={isSectorDimmed}
                      />
                    );
                  })}
                </>
              ) : null}
            </tbody>
          </table>
        </div>
      )}
      <p className="sr-only">{rowCount} uren weergegeven</p>
      {hasCollapsedDays ? (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            className="focus-ring rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:border-[var(--accent)]"
            aria-expanded={showAllDays}
            data-testid="forecast-days-toggle"
            onClick={onToggleDays}
          >
            {showAllDays
              ? "Toon minder dagen"
              : `Toon alle ${formatIntegerNl(totalDailyCount)} dagen`}
          </button>
        </div>
      ) : null}
      {dailyRows.length > 0 ? <ForecastSourceLine /> : null}
    </div>
  );
}

function DayTableSection({
  group,
  startIndex,
  currentHourIso,
  panelLayout,
  selectedWindSector,
  windFilterMode,
}: {
  group: ReturnType<typeof groupHourlyByDay>[number];
  startIndex: number;
  currentHourIso: string;
  panelLayout?: boolean;
  selectedWindSector: WindSectorCode | null;
  windFilterMode: ForecastWindFilterMode;
}) {
  return (
    <>
      <tr data-testid={`day-separator-${group.dayKey}`}>
        <th
          scope="colgroup"
          colSpan={6}
          className="bg-[var(--background)]/60 px-2 py-2 text-left text-sm font-semibold text-[var(--accent)]"
        >
          {group.dayLabel}
        </th>
      </tr>
      {group.hours.map((hour, offset) => {
        const isSectorMatch = selectedWindSector
          ? hourMatchesWindSector(hour, selectedWindSector)
          : false;
        const isSectorDimmed = Boolean(
          selectedWindSector &&
            windFilterMode === "highlight" &&
            !isSectorMatch,
        );
        const isCurrentHour = hour.time.slice(0, 13) === currentHourIso.slice(0, 13);
        return (
          <HourTableRow
            key={hour.time}
            hour={hour}
            rowIndex={startIndex + offset}
            isCurrentHour={isCurrentHour}
            panelLayout={panelLayout}
            isSectorMatch={isSectorMatch}
            isSectorDimmed={isSectorDimmed}
          />
        );
      })}
    </>
  );
}

function HourTableRow({
  hour,
  rowIndex,
  isCurrentHour = false,
  panelLayout,
  isSectorMatch = false,
  isSectorDimmed = false,
}: {
  hour: WeatherConditions;
  rowIndex: number;
  isCurrentHour?: boolean;
  panelLayout?: boolean;
  isSectorMatch?: boolean;
  isSectorDimmed?: boolean;
}) {
  const weather = describeWeather(weatherCodeForFrost(hour.weatherCode, hour.temperature2m));
  const precip = formatMmNl(hour.precipitation);
  const calm = isWindstil(hour.windSpeed10m);
  const bft = formatWindForceShortNl(hour.windSpeed10m);
  const bftLong = formatWindForceNl(hour.windSpeed10m);
  const compass = windDirectionToCompass(hour.windDirection10m);
  const hasRain = hour.precipitation > 0;
  const windLabel = calm ? "Windstil" : `${bft} ${compass}`;
  const windTitle = calm ? "Windstil" : `${bftLong} · ${compass}`;
  const bandColor = windBandColorForSpeed(hour.windSpeed10m);

  return (
    <tr
      className="forecast-table-row border-b border-[var(--border)]/70"
      data-current-hour={isCurrentHour ? "true" : undefined}
      data-wind-sector-match={isSectorMatch ? "true" : undefined}
      data-wind-sector-dimmed={isSectorDimmed ? "true" : undefined}
      style={
        isSectorMatch
          ? ({ "--sector-match-color": bandColor } as CSSProperties)
          : undefined
      }
    >
      <td className="py-2 pr-3 whitespace-nowrap tabular-nums">
        <span className={isCurrentHour ? "font-semibold text-[var(--accent)]" : undefined}>
          {formatHourlyClock(hour.time)}
        </span>
        {isCurrentHour ? (
          <span
            className="ml-1 text-[10px] font-semibold text-[var(--accent)]"
            data-testid="forecast-current-hour-label"
          >
            Nu
          </span>
        ) : null}
      </td>
      <td className="py-2 pr-3">
        {panelLayout ? (
          <span
            className="inline-flex justify-center"
            title={weather.label}
            role="img"
            aria-label={weather.label}
          >
            <ForecastConditionIcon
              kind={weather.icon}
              isDay={hour.isDay ?? true}
              rowIndex={rowIndex}
              slotId={hour.time}
            />
          </span>
        ) : (
          <span className="inline-flex items-center gap-2">
            <ForecastConditionIcon
              kind={weather.icon}
              isDay={hour.isDay ?? true}
              rowIndex={rowIndex}
              slotId={hour.time}
            />
            <span>{weather.label}</span>
          </span>
        )}
      </td>
      <td className="py-2 pr-3 font-medium tabular-nums">
        {formatIntegerNl(hour.temperature2m)}°
      </td>
      <td
        className={`py-2 pr-3 tabular-nums ${hasRain ? "font-semibold text-[var(--accent)]" : ""}`}
      >
        {precip}
      </td>
      <td className="py-2 pr-3">
        <span
          className={`forecast-row-wind inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums ${
            isSectorMatch ? "font-semibold text-[var(--foreground)]" : ""
          }`}
          title={windTitle}
          data-testid="forecast-hour-wind"
          data-wind-sector-highlight={isSectorMatch ? "true" : undefined}
        >
          {isSectorMatch ? (
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-[2px]"
              style={{ backgroundColor: bandColor }}
            />
          ) : null}
          <span>{panelLayout ? windLabel : calm ? bftLong : `${bftLong} · ${compass}`}</span>
        </span>
      </td>
      <td className="forecast-cloud-col py-2 tabular-nums">{formatPercentNl(hour.cloudCover)}</td>
    </tr>
  );
}


function DailyTableRow({
  day,
  rowIndex,
  spread,
  panelLayout,
  isSectorMatch = false,
  isSectorDimmed = false,
}: {
  day: DailyForecast;
  rowIndex: number;
  spread?: EnsembleDaySpread;
  panelLayout?: boolean;
  isSectorMatch?: boolean;
  isSectorDimmed?: boolean;
}) {
  const weatherCode = resolveDailyWeatherCode(
    day.weatherCode,
    day.precipitationSum,
    spread?.precipitationChance,
    day.temperatureMax,
  );
  const weather = describeWeather(weatherCode);
  const reconciledSpread = spread ? reconcileEnsembleDay(spread, day) : undefined;
  const precip = formatMmNl(day.precipitationSum);
  const hasRain = day.precipitationSum > 0;
  const calm = isWindstil(day.windSpeedMax);
  const bft = formatWindForceShortNl(day.windSpeedMax);
  const compass = windDirectionToCompass(day.windDirectionDominant);
  const windLabel = calm ? "Windstil" : `${bft} ${compass}`;
  const minmax = `${formatTempIntegerNl(day.temperatureMin)} / ${formatTempIntegerNl(day.temperatureMax)}`;
  const bandColor = windBandColorForSpeed(day.windSpeedMax);

  const spreadLine = reconciledSpread ? formatEnsembleSpreadLineNl(reconciledSpread) : null;

  return (
    <>
    <tr
      className={spreadLine ? "forecast-table-row" : "forecast-table-row border-b border-[var(--border)]/70"}
      data-testid={`forecast-day-row-${day.date}`}
      data-wind-sector-match={isSectorMatch ? "true" : undefined}
      data-wind-sector-dimmed={isSectorDimmed ? "true" : undefined}
      style={
        isSectorMatch
          ? ({ "--sector-match-color": bandColor } as CSSProperties)
          : undefined
      }
    >
      <td className="forecast-day-date py-2 pr-3 whitespace-nowrap">
        {formatForecastDayNl(day.date)}
      </td>
      <td className="py-2 pr-3">
        <span
          className="inline-flex justify-center"
          title={weather.label}
          role="img"
          aria-label={weather.label}
        >
          <ForecastConditionIcon
            kind={weather.icon}
            isDay
            rowIndex={rowIndex}
            slotId={day.date}
          />
        </span>
      </td>
      <td className="py-2 pr-3 font-medium tabular-nums">
        <span className="forecast-day-minmax whitespace-nowrap" data-testid="forecast-day-minmax">
          {minmax}
        </span>
      </td>
      <td
        className={`forecast-day-precip py-2 pr-3 tabular-nums whitespace-nowrap ${hasRain ? "font-semibold text-[var(--accent)]" : ""}`}
      >
        {precip}
      </td>
      <td className="py-2 pr-3">
        <span
          className={`forecast-day-wind forecast-row-wind inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums ${
            isSectorMatch ? "font-semibold text-[var(--foreground)]" : ""
          }`}
          title={calm ? "Windstil" : `${formatWindForceNl(day.windSpeedMax)} · ${compass}`}
          data-testid="forecast-day-wind"
          data-wind-sector-highlight={isSectorMatch ? "true" : undefined}
        >
          {isSectorMatch ? (
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-[2px]"
              style={{ backgroundColor: bandColor }}
            />
          ) : null}
          <span>{windLabel}</span>
        </span>
      </td>
      <td className="forecast-cloud-col py-2 tabular-nums" aria-hidden={panelLayout ? true : undefined}>
        {panelLayout ? null : "—"}
      </td>
    </tr>
    {spreadLine ? (
      <tr
        className="forecast-table-spread-row border-b border-[var(--border)]/70"
        data-testid={`forecast-day-spread-${day.date}`}
        data-wind-sector-match={isSectorMatch ? "true" : undefined}
        data-wind-sector-dimmed={isSectorDimmed ? "true" : undefined}
        style={
          isSectorMatch
            ? ({ "--sector-match-color": bandColor } as CSSProperties)
            : undefined
        }
      >
        <td
          colSpan={6}
          className="forecast-day-spread-cell px-2 pb-2 pt-0 text-left text-[var(--muted)]"
        >
          <span
            className="forecast-day-spread whitespace-nowrap"
            data-testid={`forecast-day-spread-text-${day.date}`}
          >
            {spreadLine}
          </span>
        </td>
      </tr>
    ) : null}
    </>
  );
}

function HourCard({
  hour,
  rowIndex,
  compact,
  isSectorMatch = false,
  isSectorDimmed = false,
}: {
  hour: WeatherConditions;
  rowIndex: number;
  compact?: boolean;
  isSectorMatch?: boolean;
  isSectorDimmed?: boolean;
}) {
  const weather = describeWeather(weatherCodeForFrost(hour.weatherCode, hour.temperature2m));
  const precip = formatMmNl(hour.precipitation);
  const hasRain = hour.precipitation > 0;
  const calm = isWindstil(hour.windSpeed10m);
  const compass = windDirectionToCompass(hour.windDirection10m);
  const windLabel = calm
    ? "Windstil"
    : `${formatWindForceShortNl(hour.windSpeed10m)} ${compass}`;
  const bandColor = windBandColorForSpeed(hour.windSpeed10m);

  return (
    <article
      className={`forecast-hour-card snap-start shrink-0 rounded-lg border border-[var(--border)] bg-[var(--background)]/50 px-3 py-2 ${compact ? "w-28" : ""}`}
      data-wind-sector-match={isSectorMatch ? "true" : undefined}
      data-wind-sector-dimmed={isSectorDimmed ? "true" : undefined}
      style={
        isSectorMatch
          ? ({ "--sector-match-color": bandColor } as CSSProperties)
          : undefined
      }
    >
      <p className="text-xs font-medium tabular-nums">{formatHourlyClock(hour.time)}</p>
      <div className="mt-1 flex justify-center">
        <ForecastConditionIcon
          kind={weather.icon}
          isDay={hour.isDay ?? true}
          rowIndex={rowIndex}
          slotId={hour.time}
        />
      </div>
      <p className="mt-1 text-center text-lg font-bold tabular-nums">
        {formatIntegerNl(hour.temperature2m)}°
      </p>
      <p
        className={`text-center text-xs tabular-nums ${hasRain ? "font-semibold text-[var(--accent)]" : "text-[var(--muted)]"}`}
      >
        {precip}
      </p>
      <p
        className="mt-1 flex items-center justify-center gap-1 whitespace-nowrap text-xs font-medium tabular-nums"
        title={windLabel}
        data-testid="forecast-hour-card-wind"
      >
        {isSectorMatch ? (
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rounded-[2px]"
            style={{ backgroundColor: bandColor }}
          />
        ) : null}
        <span aria-hidden>{windLabel}</span>
        <span className="sr-only">Wind {windLabel}</span>
      </p>
    </article>
  );
}
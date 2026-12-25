"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

import { loadedBufferMask } from "@/lib/radar/buffer-fill";
import { shouldPulseRadarPlayhead } from "@/lib/radar/frame-precipitation";
import {
  detectPhaseTransition,
  formatTimelineAriaValuetext,
  formatTimelineLabel,
  formatTimelineLabelCompact,
  formatTimelineLabelCompactShort,
  timelineProgressFraction,
  timelineSplitPercent,
  type RadarPhase,
  type RadarPhaseTransition,
  type RadarTimelineEntry,
} from "@/lib/radar/timeline";
import { formatAmsterdamClock } from "@/lib/weather/format";

type RainRadarControlsProps = {
  timeline: RadarTimelineEntry[];
  nowIndex: number;
  index: number;
  playing: boolean;
  onIndexChange: (index: number) => void;
  onTogglePlay: () => void;
  onStepBack: () => void;
  onStepForward: () => void;
  disabled?: boolean;
  playDisabled?: boolean;
  /** Show the reduced-motion notice next to the playback controls. */
  reducedMotion?: boolean;
  lagNotice?: string | null;
  /** Timeline indices whose image is already in the client cache. */
  loadedIndices?: ReadonlySet<number>;
  /** Index the loop started on (for tests; autoplay may already have moved). */
  initialIndex?: number | null;
  /** Tighter layout in the map-first mobile chrome */
  mapFirst?: boolean;
  /** Extra control at the end of the first row (mobile collapse toggle). */
  trailing?: ReactNode;
  /** True when active precipitation echoes are detected on the currently shown radar frame. */
  precipitationActive?: boolean;
};

const PHASE_TRANSITION_MS = 440;

function PlayPauseGlyph({ playing }: { playing: boolean }) {
  return (
    <span className="radar-play-icon-stack" aria-hidden="true" data-playing={playing ? "true" : "false"}>
      <svg
        className="radar-play-icon radar-play-icon--play h-5 w-5"
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M8 5.2v13.6c0 .7.75 1.13 1.35.78l10.6-6.8a.9.9 0 0 0 0-1.56L9.35 4.42A.9.9 0 0 0 8 5.2z" />
      </svg>
      <svg
        className="radar-play-icon radar-play-icon--pause h-5 w-5"
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <rect x="6" y="5" width="4.2" height="14" rx="1.2" />
        <rect x="13.8" y="5" width="4.2" height="14" rx="1.2" />
      </svg>
    </span>
  );
}

function IconStepPrev() {
  return (
    <svg
      aria-hidden="true"
      className="radar-step-icon radar-step-icon--prev h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

function IconStepNext() {
  return (
    <svg
      aria-hidden="true"
      className="radar-step-icon radar-step-icon--next h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

const controlButtonClass =
  "focus-ring radar-ctrl-btn inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-medium";

export function RainRadarControls({
  timeline,
  nowIndex,
  index,
  playing,
  onIndexChange,
  onTogglePlay,
  onStepBack,
  onStepForward,
  disabled,
  playDisabled,
  reducedMotion,
  lagNotice,
  loadedIndices,
  initialIndex = null,
  mapFirst,
  trailing,
  precipitationActive = false,
}: RainRadarControlsProps) {
  const [now, setNow] = useState(() => new Date());
  const [scrubbing, setScrubbing] = useState(false);
  const [phaseTransition, setPhaseTransition] = useState<RadarPhaseTransition>(null);
  const [transitionPulseId, setTransitionPulseId] = useState(0);
  const currentEntry = timeline[index] ?? null;
  const currentPhase: RadarPhase | undefined = currentEntry?.phase;
  const prevPhaseRef = useRef<RadarPhase | null>(currentPhase ?? null);

  useEffect(() => {
    const prev = prevPhaseRef.current;
    const next = currentPhase ?? null;
    prevPhaseRef.current = next;

    const transition = detectPhaseTransition(prev, next);
    if (!transition) {
      return;
    }

    setPhaseTransition(transition);
    setTransitionPulseId((id) => id + 1);
    const timerId = window.setTimeout(() => {
      setPhaseTransition(null);
    }, PHASE_TRANSITION_MS);
    return () => window.clearTimeout(timerId);
  }, [currentPhase]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const clockLabel = currentEntry ? formatTimelineLabel(currentEntry, now) : "—";
  const clockLabelCompact = currentEntry ? formatTimelineLabelCompact(currentEntry, now) : "—";
  const clockLabelCompactShort = currentEntry
    ? formatTimelineLabelCompactShort(currentEntry, now)
    : "—";
  const maxIndex = Math.max(0, timeline.length - 1);
  const hasForecast = nowIndex >= 0 && nowIndex < timeline.length - 1;
  const splitPercent = timelineSplitPercent(nowIndex, timeline.length);
  const progressFraction = timelineProgressFraction(index, timeline.length);
  const timelineStyle = {
    "--radar-split": String(splitPercent / 100),
    "--radar-progress": String(progressFraction),
  } as CSSProperties;
  const nowEntry = nowIndex >= 0 ? (timeline[nowIndex] ?? null) : null;
  const framesLoading = Boolean(
    loadedIndices && timeline.length > 1 && loadedIndices.size < timeline.length,
  );
  const bufferMask =
    loadedIndices && timeline.length > 1
      ? loadedBufferMask(loadedIndices, timeline.length)
      : null;

  const playLabel = playing ? "Pauze" : "Afspelen";
  const buttonClass = mapFirst
    ? // Mobile: still a full 44×44 tap target (WCAG 2.5.5), just a lighter fill.
      `${controlButtonClass} max-lg:bg-[var(--background)] max-lg:px-2`
    : controlButtonClass;

  const isObservation = currentPhase === "observation";
  const isForecast = currentPhase === "forecast";
  const pulsePlayhead = shouldPulseRadarPlayhead({
    precipitationDetected: precipitationActive,
    disabled,
    scrubbing,
    reducedMotion,
  });

  return (
    <div
      className={`radar-timeline-scope flex flex-col ${mapFirst ? "gap-1.5 max-lg:gap-0.5" : "gap-3"}`}
      data-testid="rain-radar-controls"
      data-variant={mapFirst ? "map-first" : "default"}
      data-phase={currentPhase}
      data-phase-transition={phaseTransition ?? undefined}
      data-scrubbing={scrubbing ? "true" : "false"}
      data-playing={playing ? "true" : "false"}
      data-precip-active={precipitationActive ? "true" : "false"}
      data-initial-index={initialIndex ?? undefined}
      data-loaded-count={loadedIndices?.size ?? 0}
      style={timelineStyle}
    >
      <div
        className={`flex items-center gap-2 ${mapFirst ? "max-lg:min-w-0 max-lg:gap-1" : "flex-wrap"}`}
      >
        <button
          type="button"
          className={`${buttonClass} radar-step-btn radar-step-btn--prev ${mapFirst ? "max-lg:hidden" : ""}`}
          onClick={onStepBack}
          disabled={disabled || index <= 0}
          aria-label="Vorige radarbeeld"
        >
          <IconStepPrev />
        </button>
        <button
          type="button"
          className={`${buttonClass} radar-play-btn ${mapFirst ? "" : "min-w-[7.5rem]"}`}
          onClick={onTogglePlay}
          disabled={disabled || playDisabled || timeline.length < 2}
          aria-pressed={playing}
          data-playing={playing ? "true" : "false"}
          data-phase={currentPhase}
          data-testid="rain-radar-play"
        >
          <PlayPauseGlyph playing={playing} />
          <span className={mapFirst ? "max-lg:sr-only" : undefined}>{playLabel}</span>
        </button>
        <button
          type="button"
          className={`${buttonClass} radar-step-btn radar-step-btn--next ${mapFirst ? "max-lg:hidden" : ""}`}
          onClick={onStepForward}
          disabled={disabled || index >= maxIndex}
          aria-label="Volgende radarbeeld"
        >
          <IconStepNext />
        </button>
        <div
          className={
            mapFirst
              ? "ml-auto flex min-w-0 flex-col max-lg:ml-1.5 max-lg:flex-1 lg:items-end"
              : "ml-auto flex min-w-0 flex-col items-end"
          }
        >
          <time
            className={`radar-timeline-clock ${
              isForecast ? "radar-timeline-clock--forecast " : ""
            }${
              mapFirst
                ? "min-w-0 whitespace-nowrap text-sm font-semibold tabular-nums max-lg:truncate"
                : "text-sm font-semibold tabular-nums"
            }`}
            dateTime={currentEntry?.time ?? undefined}
            data-testid="rain-radar-clock"
            data-phase={currentPhase}
            data-phase-transition={phaseTransition ?? undefined}
          >
            <span
              key={currentPhase ?? "none"}
              className="radar-timeline-clock-inner"
              data-phase-transition={phaseTransition ?? undefined}
            >
              {mapFirst ? (
                <>
                  <span className="max-lg:hidden">{clockLabel}</span>
                  <span className="lg:hidden" aria-hidden="true" data-testid="rain-radar-clock-compact">
                    <span className="radar-clock-compact-long">{clockLabelCompact}</span>
                    <span className="radar-clock-compact-short">{clockLabelCompactShort}</span>
                  </span>
                  <span className="sr-only lg:hidden">{clockLabel}</span>
                </>
              ) : (
                clockLabel
              )}
            </span>
          </time>
          {framesLoading ? (
            <span
              className="radar-timeline-loading-frames"
              data-testid="rain-radar-loading-frames"
              aria-live="polite"
            >
              beelden laden…
            </span>
          ) : null}
        </div>
        {trailing}
      </div>

      {reducedMotion ? (
        <p
          className={`text-xs leading-tight text-[var(--muted)] ${mapFirst ? "max-lg:text-[10px]" : ""}`}
          data-testid="rain-radar-reduced-motion"
        >
          Animatie staat uit (minder beweging)
        </p>
      ) : null}

      <label className={`flex flex-col gap-1 ${mapFirst ? "py-0.5 max-lg:gap-0 max-lg:py-0" : "py-2"}`}>
        <span className="sr-only">Tijdlijn regenradar</span>
        <div className="radar-timeline-slider">
          {framesLoading ? (
            <div
              className="radar-timeline-buffer"
              aria-hidden="true"
              data-testid="radar-timeline-pending"
            />
          ) : null}
          <div
            className="radar-timeline-track"
            aria-hidden="true"
            style={
              bufferMask
                ? { maskImage: bufferMask, WebkitMaskImage: bufferMask }
                : undefined
            }
          >
            <span
              className="radar-timeline-segment radar-timeline-segment--obs"
              data-active={isObservation ? "true" : "false"}
            />
            {hasForecast ? (
              <span
                className="radar-timeline-segment radar-timeline-segment--forecast"
                data-active={isForecast ? "true" : "false"}
              />
            ) : null}
          </div>
          {hasForecast ? (
            <span
              className="radar-timeline-split-notch"
              aria-hidden="true"
              data-crossing={phaseTransition ? "true" : "false"}
            />
          ) : null}
          <input
            type="range"
            className={`focus-ring radar-range-input radar-timeline-range ${mapFirst ? "radar-range-input--slim max-lg:h-1" : ""}`}
            min={0}
            max={maxIndex}
            step={1}
            value={index}
            onPointerDown={() => setScrubbing(true)}
            onPointerUp={() => setScrubbing(false)}
            onPointerCancel={() => setScrubbing(false)}
            onBlur={() => setScrubbing(false)}
            onChange={(event) => onIndexChange(Number(event.target.value))}
            disabled={disabled || timeline.length === 0}
            aria-valuetext={
              currentEntry
                ? formatTimelineAriaValuetext(
                    currentEntry,
                    index,
                    timeline.length,
                    now,
                  )
                : `Beeld ${index + 1} van ${timeline.length}`
            }
            aria-label="Tijdlijn regenradar"
            data-testid="rain-radar-slider"
          />
          {timeline.length > 0 ? (
            <div className="radar-timeline-playhead-rail" aria-hidden="true">
              <div className="radar-timeline-playhead-mover">
                <span
                  className="radar-timeline-thumb"
                  data-phase={currentPhase}
                  data-precip-active={pulsePlayhead ? "true" : "false"}
                  data-testid="radar-timeline-thumb"
                >
                  {pulsePlayhead ? (
                    <span
                      className="radar-timeline-thumb-precip-pulse"
                      data-phase={currentPhase}
                      data-testid="radar-timeline-precip-pulse"
                    />
                  ) : null}
                  <span className="radar-timeline-thumb-core" />
                  {transitionPulseId > 0 && phaseTransition ? (
                    <span
                      key={transitionPulseId}
                      className="radar-timeline-thumb-ring"
                      data-phase={currentPhase}
                    />
                  ) : null}
                </span>
              </div>
            </div>
          ) : null}
        </div>
        <div
          className={`radar-timeline-labels ${mapFirst ? "radar-timeline-labels--compact" : ""}`}
        >
          <span
            className="radar-timeline-label radar-timeline-label--observation"
            data-active={isObservation ? "true" : "false"}
            data-testid="rain-radar-label-observation"
          >
            waarneming
          </span>
          <span
            className="radar-timeline-now"
            data-crossing={phaseTransition ? "true" : "false"}
            data-testid="rain-radar-now-marker"
            aria-hidden="true"
          >
            <span className="radar-timeline-now-tick" />
            <span className="radar-timeline-now-text">nu</span>
          </span>
          {hasForecast ? (
            <span
              className="radar-timeline-label radar-timeline-label--forecast"
              data-active={isForecast ? "true" : "false"}
              data-testid="rain-radar-label-forecast"
            >
              verwachting
            </span>
          ) : null}
        </div>
        <div
          className={`radar-timeline-clocks justify-between text-xs text-[var(--muted)] ${mapFirst ? "hidden lg:flex" : "flex"}`}
        >
          <span>{timeline[0] ? formatAmsterdamClock(timeline[0].time) : "—"}</span>
          {hasForecast && nowEntry ? (
            <span className="radar-timeline-clock-now">
              {formatAmsterdamClock(nowEntry.time)}
            </span>
          ) : null}
          <span className="text-right">
            {timeline[timeline.length - 1]
              ? formatAmsterdamClock(timeline[timeline.length - 1].time)
              : "—"}
          </span>
        </div>
      </label>

      {lagNotice ? (
        <p
          className={`text-[var(--stale-fg)] ${mapFirst ? "text-[10px] max-lg:leading-tight" : "text-xs"}`}
          data-testid="rain-radar-lag-notice"
        >
          {lagNotice}
        </p>
      ) : null}
    </div>
  );
}

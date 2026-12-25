"use client";

import { useEffect, useState } from "react";

import { IconChevronUp } from "@/components/icons/ChromeIcons";
import {
  formatTimelineLabel,
  formatTimelineLabelCompact,
  type RadarTimelineEntry,
} from "@/lib/radar/timeline";

type RainRadarMiniBarProps = {
  entry: RadarTimelineEntry | null;
  playing: boolean;
  playDisabled: boolean;
  lagNotice?: string | null;
  onTogglePlay: () => void;
  onExpand: () => void;
  controlsId: string;
};

/** Folded mobile radar bar: play/pause, the shown time and an unfold button. */
export function RainRadarMiniBar({
  entry,
  playing,
  playDisabled,
  lagNotice,
  onTogglePlay,
  onExpand,
  controlsId,
}: RainRadarMiniBarProps) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <>
      <button
        type="button"
        className="map-first-chrome-icon-button radar-ctrl-btn radar-play-btn focus-ring"
        onClick={onTogglePlay}
        disabled={playDisabled}
        aria-label={playing ? "Pauzeer animatie" : "Speel animatie af"}
        aria-pressed={playing}
        data-playing={playing ? "true" : "false"}
        data-phase={entry?.phase}
        data-testid="rain-radar-mini-play"
      >
        <span
          className="radar-play-icon-stack"
          aria-hidden="true"
          data-playing={playing ? "true" : "false"}
        >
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
      </button>
      <time
        className={`radar-timeline-clock min-w-0 flex-1 whitespace-nowrap text-sm font-semibold tabular-nums ${
          entry?.phase === "forecast" ? "radar-timeline-clock--forecast" : ""
        }`}
        dateTime={entry?.time ?? undefined}
        data-phase={entry?.phase}
        data-testid="rain-radar-mini-clock"
      >
        <span aria-hidden="true">{entry ? formatTimelineLabelCompact(entry, now) : "—"}</span>
        <span className="sr-only">{entry ? formatTimelineLabel(entry, now) : "—"}</span>
        {lagNotice ? (
          <span className="ml-1.5 text-xs font-medium text-[var(--stale-fg)]">· achter</span>
        ) : null}
      </time>
      <button
        type="button"
        className="map-first-chrome-icon-button map-first-chrome-icon-button--bottom radar-ctrl-btn focus-ring"
        onClick={onExpand}
        aria-label="Radarbalk uitklappen"
        aria-expanded={false}
        aria-controls={controlsId}
        data-testid="rain-radar-bar-toggle"
      >
        <IconChevronUp />
      </button>
    </>
  );
}

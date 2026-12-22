"use client";

import type { ReactNode } from "react";

export type MapLayerStatus = "off" | "loading" | "ready" | "unavailable";

type MapLayerToggleProps = {
  on: boolean;
  label: string;
  hour: string | null;
  caption: ReactNode;
  captionId: string;
  containerClassName: string;
  containerTestId: string;
  buttonClassName?: string;
  buttonTestId: string;
  labelTestId: string;
  captionTestId: string;
  captionClassName?: string;
  ariaLabel?: string;
  hideHourOnMobile?: boolean;
  leadingVisual?: ReactNode;
  controls?: ReactNode;
  srStatus?: ReactNode;
  onToggle: () => void;
};

/**
 * Shared toggle pill for optional map layers (Model grid, Atmosphere, Clouds).
 * Keeps consistent styling, accessibility attributes, and responsive layout.
 */
export function MapLayerToggle({
  on,
  label,
  hour,
  caption,
  captionId,
  containerClassName,
  containerTestId,
  buttonClassName,
  buttonTestId,
  labelTestId,
  captionTestId,
  captionClassName = "",
  ariaLabel,
  hideHourOnMobile = false,
  leadingVisual,
  controls,
  srStatus,
  onToggle,
}: MapLayerToggleProps) {
  return (
    <div className={containerClassName} data-testid={containerTestId}>
      <button
        type="button"
        className={`map-layer-toggle ${buttonClassName ?? ""} focus-ring`.trim()}
        aria-pressed={on}
        aria-describedby={captionId}
        aria-label={ariaLabel}
        onClick={onToggle}
        data-testid={buttonTestId}
      >
        <span className="map-layer-toggle__check" aria-hidden>
          ✓
        </span>
        {leadingVisual}
        <span data-testid={labelTestId}>
          {label}
          {hour ? (
            <span className={`tabular-nums ${hideHourOnMobile ? "max-lg:hidden" : ""}`}>
              {" "}
              {hour}
            </span>
          ) : null}
        </span>
      </button>
      {controls}
      <span
        id={captionId}
        className={`min-w-0 text-[var(--muted)] ${captionClassName}`.trim()}
        data-testid={captionTestId}
      >
        {caption}
      </span>
      {srStatus}
    </div>
  );
}

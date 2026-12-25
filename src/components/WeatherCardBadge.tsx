import type { ReactNode } from "react";

type WeatherCardBadgeProps = {
  children: ReactNode;
};

/**
 * Quiet unboxed metadata label placed beside card titles (no pill borders or
 * box clutter) to keep visual focus on the weather readings themselves.
 */
export function WeatherCardBadge({ children }: WeatherCardBadgeProps) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--muted)]">
      <span aria-hidden="true" className="opacity-60">
        ·
      </span>
      <span>{children}</span>
    </span>
  );
}
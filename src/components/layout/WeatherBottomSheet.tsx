"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type TransitionEvent as ReactTransitionEvent,
} from "react";

import { IconMap } from "@/components/icons/ChromeIcons";

export type BottomSheetSnap = "peek" | "expanded";

type WeatherBottomSheetProps = {
  snap: BottomSheetSnap;
  onSnapChange: (snap: BottomSheetSnap) => void;
  onLayoutSettled: () => void;
  placeName?: string | null;
  peek: ReactNode;
  children: ReactNode;
  /** Height in px used for positioning radar controls above the sheet */
  onVisibleHeightChange: (heightPx: number) => void;
};

export function WeatherBottomSheet({
  snap,
  onSnapChange,
  onLayoutSettled,
  placeName,
  peek,
  children,
  onVisibleHeightChange,
}: WeatherBottomSheetProps) {
  const sheetId = useId();
  const headingId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const dragStartY = useRef<number | null>(null);
  const snapAtDragStart = useRef<BottomSheetSnap>("peek");

  const measure = useCallback(() => {
    const el = sheetRef.current;
    if (!el) {
      return;
    }
    const rect = el.getBoundingClientRect();
    const visible = window.innerHeight - rect.top;
    onVisibleHeightChange(Math.max(visible, 0));
  }, [onVisibleHeightChange]);

  useEffect(() => {
    measure();
    const ro = new ResizeObserver(() => measure());
    if (sheetRef.current) {
      ro.observe(sheetRef.current);
    }
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure, snap, dragOffset]);

  const handleTransitionEnd = (event: ReactTransitionEvent<HTMLDivElement>) => {
    if (event.propertyName === "transform") {
      onLayoutSettled();
      measure();
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && snap === "expanded") {
        event.preventDefault();
        onSnapChange("peek");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [snap, onSnapChange]);

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    dragStartY.current = event.clientY;
    snapAtDragStart.current = snap;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (dragStartY.current === null) {
      return;
    }
    const delta = event.clientY - dragStartY.current;
    setDragOffset(delta);
  };

  const finishDrag = (event: React.PointerEvent) => {
    if (dragStartY.current === null) {
      return;
    }
    const delta = event.clientY - dragStartY.current;
    dragStartY.current = null;
    setDragOffset(0);

    const prefersReduced =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (Math.abs(delta) < 8) {
      return;
    }

    if (delta < -40) {
      onSnapChange("expanded");
    } else if (delta > 40) {
      onSnapChange("peek");
    } else if (snapAtDragStart.current === "peek" && delta < 0) {
      onSnapChange("expanded");
    } else if (snapAtDragStart.current === "expanded" && delta > 0) {
      onSnapChange("peek");
    }

    if (prefersReduced) {
      onLayoutSettled();
    }
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
  };

  const transformStyle =
    dragOffset !== 0
      ? `translateY(${Math.min(dragOffset, 120)}px)`
      : undefined;

  return (
    <div
      ref={sheetRef}
      id={sheetId}
      className={`weather-bottom-sheet weather-bottom-sheet--${snap}`}
      style={transformStyle ? { transform: transformStyle } : undefined}
      onTransitionEnd={handleTransitionEnd}
      data-testid="weather-bottom-sheet"
      data-sheet-snap={snap}
      role="region"
      aria-labelledby={headingId}
    >
      <div
        className="weather-bottom-sheet__handle"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        data-testid="weather-sheet-handle"
      >
        <span className="weather-bottom-sheet__grab" aria-hidden />
        <span className="sr-only">
          Sleep om weerdetails te vergroten of te verkleinen
        </span>
      </div>

      {snap === "expanded" ? (
        <header
          className="weather-bottom-sheet__expanded-header"
          data-testid="weather-sheet-header"
        >
          <h2
            id={headingId}
            className="min-w-0 flex-1 truncate text-base font-semibold tracking-tight text-[var(--foreground)]"
          >
            {placeName ? `Weer · ${placeName}` : "Weerdetails"}
          </h2>
          <button
            type="button"
            className="focus-ring inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-xs font-semibold text-[var(--foreground)]"
            onClick={() => onSnapChange("peek")}
            aria-expanded
            aria-controls={sheetId}
            data-testid="weather-sheet-expand"
          >
            <IconMap className="h-4 w-4 text-[var(--accent)]" />
            <span>Kaart</span>
          </button>
        </header>
      ) : (
        <h2 id={headingId} className="sr-only">
          Weerdetails
        </h2>
      )}

      <div
        className={`weather-bottom-sheet__peek${
          snap === "expanded" ? " weather-bottom-sheet__peek--hidden" : ""
        }`}
        hidden={snap === "expanded"}
        data-testid="weather-bottom-sheet-peek"
      >
        {peek}
      </div>

      {snap === "expanded" ? (
        <div className="weather-bottom-sheet__body">{children}</div>
      ) : null}
    </div>
  );
}
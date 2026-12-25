import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { RadarTimelineEntry } from "@/lib/radar/timeline";

import { RainRadarControls } from "./RainRadarControls";

const SAMPLE_TIMELINE: RadarTimelineEntry[] = [
  {
    time: "2026-11-20T09:50:00Z",
    phase: "observation",
    leadMinutes: null,
    reference: null,
  },
  {
    time: "2026-11-20T09:55:00Z",
    phase: "observation",
    leadMinutes: null,
    reference: null,
  },
  {
    time: "2026-11-20T10:00:00Z",
    phase: "observation",
    leadMinutes: null,
    reference: null,
  },
  {
    time: "2026-11-20T10:05:00Z",
    phase: "forecast",
    leadMinutes: 5,
    reference: "2026-11-20T10:00:00Z",
  },
  {
    time: "2026-11-20T10:10:00Z",
    phase: "forecast",
    leadMinutes: 10,
    reference: "2026-11-20T10:00:00Z",
  },
];

function renderControls(overrides: Partial<Parameters<typeof RainRadarControls>[0]> = {}) {
  return render(
    <RainRadarControls
      timeline={SAMPLE_TIMELINE}
      nowIndex={2}
      index={2}
      playing={false}
      onIndexChange={vi.fn()}
      onTogglePlay={vi.fn()}
      onStepBack={vi.fn()}
      onStepForward={vi.fn()}
      {...overrides}
    />,
  );
}

describe("RainRadarControls transitions", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("exposes progress fraction, active observation label, and thumb phase", () => {
    renderControls({ index: 2 });
    const controls = screen.getByTestId("rain-radar-controls");
    expect(controls.getAttribute("data-phase")).toBe("observation");
    expect(controls.getAttribute("data-phase-transition")).toBeNull();
    expect(controls.style.getPropertyValue("--radar-progress")).toBe("0.5");
    expect(screen.getByTestId("rain-radar-label-observation").getAttribute("data-active")).toBe(
      "true",
    );
    expect(screen.getByTestId("rain-radar-label-forecast").getAttribute("data-active")).toBe(
      "false",
    );
    expect(screen.getByTestId("radar-timeline-thumb").getAttribute("data-phase")).toBe(
      "observation",
    );
  });

  it("signals to-forecast and to-observation transitions and auto-clears after 440ms", () => {
    vi.useFakeTimers();
    const { rerender } = renderControls({ index: 2 });
    const controls = screen.getByTestId("rain-radar-controls");

    rerender(
      <RainRadarControls
        timeline={SAMPLE_TIMELINE}
        nowIndex={2}
        index={3}
        playing
        onIndexChange={vi.fn()}
        onTogglePlay={vi.fn()}
        onStepBack={vi.fn()}
        onStepForward={vi.fn()}
      />,
    );

    expect(controls.getAttribute("data-phase")).toBe("forecast");
    expect(controls.getAttribute("data-phase-transition")).toBe("to-forecast");
    expect(controls.style.getPropertyValue("--radar-progress")).toBe("0.75");
    expect(screen.getByTestId("rain-radar-label-forecast").getAttribute("data-active")).toBe(
      "true",
    );
    expect(screen.getByTestId("rain-radar-label-observation").getAttribute("data-active")).toBe(
      "false",
    );
    expect(screen.getByTestId("rain-radar-now-marker").getAttribute("data-crossing")).toBe("true");

    act(() => {
      vi.advanceTimersByTime(440);
    });
    expect(controls.getAttribute("data-phase-transition")).toBeNull();
    expect(screen.getByTestId("rain-radar-now-marker").getAttribute("data-crossing")).toBe("false");

    rerender(
      <RainRadarControls
        timeline={SAMPLE_TIMELINE}
        nowIndex={2}
        index={1}
        playing={false}
        onIndexChange={vi.fn()}
        onTogglePlay={vi.fn()}
        onStepBack={vi.fn()}
        onStepForward={vi.fn()}
      />,
    );

    expect(controls.getAttribute("data-phase")).toBe("observation");
    expect(controls.getAttribute("data-phase-transition")).toBe("to-observation");
    expect(controls.style.getPropertyValue("--radar-progress")).toBe("0.25");
  });

  it("toggles data-scrubbing during pointer drag on the range slider", () => {
    renderControls({ index: 1 });
    const controls = screen.getByTestId("rain-radar-controls");
    const slider = screen.getByTestId("rain-radar-slider");

    expect(controls.getAttribute("data-scrubbing")).toBe("false");
    fireEvent.pointerDown(slider);
    expect(controls.getAttribute("data-scrubbing")).toBe("true");
    fireEvent.pointerUp(slider);
    expect(controls.getAttribute("data-scrubbing")).toBe("false");
  });

  it("renders the smooth playhead pulse only when precipitation is actively detected and not scrubbing or reduced-motion", () => {
    const { rerender } = renderControls({ index: 2, precipitationActive: false });
    expect(screen.queryByTestId("radar-timeline-precip-pulse")).toBeNull();
    expect(screen.getByTestId("radar-timeline-thumb").getAttribute("data-precip-active")).toBe(
      "false",
    );

    rerender(
      <RainRadarControls
        timeline={SAMPLE_TIMELINE}
        nowIndex={2}
        index={2}
        playing={false}
        precipitationActive
        onIndexChange={vi.fn()}
        onTogglePlay={vi.fn()}
        onStepBack={vi.fn()}
        onStepForward={vi.fn()}
      />,
    );
    expect(screen.getByTestId("radar-timeline-precip-pulse")).toBeTruthy();
    expect(screen.getByTestId("radar-timeline-thumb").getAttribute("data-precip-active")).toBe(
      "true",
    );

    // Pause continuous pulse while actively dragging the slider
    const slider = screen.getByTestId("rain-radar-slider");
    fireEvent.pointerDown(slider);
    expect(screen.queryByTestId("radar-timeline-precip-pulse")).toBeNull();
    fireEvent.pointerUp(slider);
    expect(screen.getByTestId("radar-timeline-precip-pulse")).toBeTruthy();

    // Respect reducedMotion prop
    rerender(
      <RainRadarControls
        timeline={SAMPLE_TIMELINE}
        nowIndex={2}
        index={2}
        playing={false}
        precipitationActive
        reducedMotion
        onIndexChange={vi.fn()}
        onTogglePlay={vi.fn()}
        onStepBack={vi.fn()}
        onStepForward={vi.fn()}
      />,
    );
    expect(screen.queryByTestId("radar-timeline-precip-pulse")).toBeNull();
  });
});

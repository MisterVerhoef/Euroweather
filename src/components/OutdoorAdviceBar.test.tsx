import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { WeatherForecastResponse } from "@/lib/weather/types";

import { OutdoorAdviceBar } from "./OutdoorAdviceBar";

const SAMPLE_FORECAST: Pick<
  WeatherForecastResponse,
  "current" | "hourly" | "uvIndex"
> = {
  current: {
    time: "2026-06-15T12:10",
    temperature2m: 15,
    precipitation: 0,
    weatherCode: 2,
    cloudCover: 40,
    windSpeed10m: 14,
    windDirection10m: 225,
    isDay: true,
  },
  hourly: [
    {
      time: "2026-06-15T12:00",
      temperature2m: 15,
      precipitation: 0,
      weatherCode: 2,
      cloudCover: 40,
      windSpeed10m: 14,
      windDirection10m: 225,
      isDay: true,
    },
    {
      time: "2026-06-15T13:00",
      temperature2m: 16,
      precipitation: 0,
      weatherCode: 2,
      cloudCover: 45,
      windSpeed10m: 15,
      windDirection10m: 225,
      isDay: true,
    },
    {
      time: "2026-06-15T14:00",
      temperature2m: 16,
      precipitation: 0,
      weatherCode: 2,
      cloudCover: 50,
      windSpeed10m: 16,
      windDirection10m: 230,
      isDay: true,
    },
    {
      time: "2026-06-15T15:00",
      temperature2m: 15,
      precipitation: 0,
      weatherCode: 3,
      cloudCover: 75,
      windSpeed10m: 18,
      windDirection10m: 230,
      isDay: true,
    },
    {
      time: "2026-06-15T16:00",
      temperature2m: 14,
      precipitation: 0.9,
      weatherCode: 61,
      cloudCover: 90,
      windSpeed10m: 24,
      windDirection10m: 240,
      isDay: true,
    },
    {
      time: "2026-06-15T17:00",
      temperature2m: 13,
      precipitation: 1.2,
      weatherCode: 61,
      cloudCover: 95,
      windSpeed10m: 26,
      windDirection10m: 245,
      isDay: true,
    },
  ],
};

describe("OutdoorAdviceBar", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders 3-hour summary by default and switches dynamically to full today advice", () => {
    const onJump = vi.fn();
    render(
      <OutdoorAdviceBar forecast={SAMPLE_FORECAST} onJumpToForecast={onJump} />,
    );

    const bar = screen.getByTestId("outdoor-advice-bar");
    expect(bar.getAttribute("data-horizon")).toBe("3h");
    expect(screen.getByTestId("outdoor-advice-headline").textContent).toContain(
      "Droog",
    );
    expect(screen.getByTestId("outdoor-signal-cycling").textContent).toContain(
      "Goed",
    );
    expect(screen.getByTestId("outdoor-signal-gear").textContent).toContain(
      "Tussenjas",
    );

    // Switch to full rest-of-day view where rain arrives at 16:00
    fireEvent.click(screen.getByTestId("advice-horizon-today"));
    expect(bar.getAttribute("data-horizon")).toBe("today");
    expect(screen.getByTestId("outdoor-advice-headline").textContent).toContain(
      "Droog tot 16:00",
    );
    expect(screen.getByTestId("outdoor-signal-gear").textContent).toContain(
      "Regenjas",
    );

    fireEvent.click(screen.getByTestId("outdoor-advice-jump"));
    expect(onJump).toHaveBeenCalledTimes(1);
  });

  it("renders nothing gracefully when hourly data is empty", () => {
    const { container } = render(
      <OutdoorAdviceBar
        forecast={{ current: SAMPLE_FORECAST.current, hourly: [] }}
      />,
    );
    expect(container.firstChild).toBeNull();
  });
});

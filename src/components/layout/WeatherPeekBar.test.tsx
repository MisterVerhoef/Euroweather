import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { WeatherForecastResponse } from "@/lib/weather/types";

import { WeatherPeekBar } from "./WeatherPeekBar";

const TEST_FORECAST: WeatherForecastResponse = {
  location: {
    latitude: 51.8744,
    longitude: 5.0789,
    timezone: "Europe/Amsterdam",
  },
  source: {
    provider: "open-meteo",
    model: "knmi_seamless",
    retrievedAt: "2026-12-24T17:00:00Z",
  },
  modelSwitchAt: "2026-12-25T00:00",
  current: {
    time: "2026-12-24T17:00",
    temperature2m: 11,
    precipitation: 0.4,
    weatherCode: 51,
    cloudCover: 90,
    windSpeed10m: 22,
    windDirection10m: 240,
    isDay: true,
  },
  hourly: [
    {
      time: "2026-12-24T17:00",
      temperature2m: 11,
      precipitation: 0.4,
      weatherCode: 51,
      cloudCover: 90,
      windSpeed10m: 22,
      windDirection10m: 240,
      isDay: true,
    },
    {
      time: "2026-12-24T18:00",
      temperature2m: 10,
      precipitation: 0.2,
      weatherCode: 51,
      cloudCover: 85,
      windSpeed10m: 18,
      windDirection10m: 245,
      isDay: false,
    },
    {
      time: "2026-12-24T19:00",
      temperature2m: 10,
      precipitation: 0,
      weatherCode: 3,
      cloudCover: 80,
      windSpeed10m: 16,
      windDirection10m: 250,
      isDay: false,
    },
  ],
  daily: [
    {
      date: "2026-12-24",
      temperatureMin: 6,
      temperatureMax: 11,
      precipitationSum: 1.2,
      windSpeedMax: 24,
      windDirectionDominant: 240,
      weatherCode: 51,
    },
  ],
};

describe("WeatherPeekBar", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders temperature, condition, precip/wind metrics, 1-line advice, and expands on click", () => {
    const onExpand = vi.fn();
    render(
      <WeatherPeekBar
        placeName="Heukelum"
        forecast={TEST_FORECAST}
        warningColor="yellow"
        onExpand={onExpand}
      />,
    );

    expect(screen.getByTestId("weather-peek-temp").textContent).toContain("11");
    expect(screen.getByTestId("weather-peek-description").textContent).toContain("motregen");
    expect(screen.getByTestId("weather-peek-metrics").textContent).toContain("Neerslag");
    expect(screen.getByTestId("weather-peek-metrics").textContent).toContain("Wind");
    expect(screen.getByTestId("weather-peek-advice").textContent?.trim().length).toBeGreaterThan(0);
    expect(screen.getByTestId("weather-peek-warning")).toBeTruthy();

    fireEvent.click(screen.getByTestId("weather-peek-bar"));
    expect(onExpand).toHaveBeenCalledTimes(1);
  });
});

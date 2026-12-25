import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { WeatherForecastResponse } from "@/lib/weather/types";
import { CurrentWeatherCard } from "./CurrentWeatherCard";

const ENRICHED_FORECAST: WeatherForecastResponse = {
  location: {
    latitude: 52.3702,
    longitude: 4.8952,
    timezone: "Europe/Amsterdam",
  },
  source: {
    provider: "open-meteo",
    model: "knmi_seamless",
    retrievedAt: "2026-12-25T11:00:00Z",
  },
  modelSwitchAt: "2026-12-27T12:00",
  current: {
    time: "2026-12-25T12:40",
    temperature2m: 9.2,
    apparentTemperature: 6.1,
    relativeHumidity2m: 84,
    precipitation: 0.2,
    windSpeed10m: 22,
    windDirection10m: 225,
    cloudCover: 75,
    weatherCode: 2,
    isDay: true,
  },
  hourly: [],
  daily: [
    {
      date: "2026-12-25",
      temperatureMin: 4,
      temperatureMax: 10,
      precipitationSum: 0.4,
      windSpeedMax: 24,
      windDirectionDominant: 225,
      weatherCode: 2,
      sunrise: "2026-12-25T08:47",
      sunset: "2026-12-25T16:33",
    },
  ],
};

describe("CurrentWeatherCard", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders feels-like temperature, humidity, and sunrise/sunset schedule when available", () => {
    render(<CurrentWeatherCard placeName="Amsterdam" forecast={ENRICHED_FORECAST} />);

    expect(screen.getByTestId("current-feels-like").textContent).toContain("Voelt als 6°");
    expect(screen.getByTestId("current-humidity").textContent).toContain("84 %");
    expect(screen.getByTestId("current-sun-schedule")).toBeTruthy();
    expect(screen.getByTestId("current-sunrise").textContent).toContain("08:47");
    expect(screen.getByTestId("current-sunset").textContent).toContain("16:33");
    expect(screen.getByTestId("current-sun-status").textContent).toContain("Nog 3u 53m daglicht");
  });

  it("gracefully omits feels-like, humidity, and sunrise blocks when absent in legacy payloads", () => {
    const legacy: WeatherForecastResponse = {
      ...ENRICHED_FORECAST,
      current: {
        ...ENRICHED_FORECAST.current,
        apparentTemperature: undefined,
        relativeHumidity2m: undefined,
      },
      daily: [],
    };
    render(<CurrentWeatherCard placeName="Amsterdam" forecast={legacy} />);

    expect(screen.queryByTestId("current-feels-like")).toBeNull();
    expect(screen.queryByTestId("current-humidity")).toBeNull();
    expect(screen.queryByTestId("current-sun-schedule")).toBeNull();
  });
});

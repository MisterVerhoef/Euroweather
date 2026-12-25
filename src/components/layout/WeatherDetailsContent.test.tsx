import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { WeatherForecastResponse } from "@/lib/weather/types";

import { WeatherDetailsContent } from "./WeatherDetailsContent";

const TEST_FORECAST: WeatherForecastResponse = {
  location: {
    latitude: 52.3702,
    longitude: 4.8952,
    timezone: "Europe/Amsterdam",
  },
  source: {
    provider: "open-meteo",
    model: "knmi_seamless",
    retrievedAt: "2026-12-23T12:00:00Z",
  },
  modelSwitchAt: "2026-12-24T00:00",
  current: {
    time: "2026-12-23T12:00",
    temperature2m: 9,
    precipitation: 0,
    weatherCode: 3,
    cloudCover: 80,
    windSpeed10m: 26,
    windDirection10m: 225,
    isDay: true,
  },
  hourly: [
    {
      time: "2026-12-23T12:00",
      temperature2m: 9,
      precipitation: 0,
      weatherCode: 3,
      cloudCover: 80,
      windSpeed10m: 26,
      windDirection10m: 225, // ZW
      isDay: true,
    },
    {
      time: "2026-12-23T13:00",
      temperature2m: 9,
      precipitation: 0.4,
      weatherCode: 61,
      cloudCover: 90,
      windSpeed10m: 42,
      windDirection10m: 315, // NW
      isDay: true,
    },
    {
      time: "2026-12-23T14:00",
      temperature2m: 8,
      precipitation: 0,
      weatherCode: 1,
      cloudCover: 35,
      windSpeed10m: 18,
      windDirection10m: 270, // W
      isDay: true,
    },
    {
      time: "2026-12-23T15:00",
      temperature2m: 8,
      precipitation: 0,
      weatherCode: 3,
      cloudCover: 70,
      windSpeed10m: 36,
      windDirection10m: 310, // NW
      isDay: true,
    },
  ],
  daily: [
    {
      date: "2026-12-24",
      temperatureMin: 4,
      temperatureMax: 9,
      precipitationSum: 0,
      windSpeedMax: 34,
      windDirectionDominant: 315, // NW
      weatherCode: 3,
    },
    {
      date: "2026-12-25",
      temperatureMin: 3,
      temperatureMax: 7,
      precipitationSum: 1.2,
      windSpeedMax: 20,
      windDirectionDominant: 90, // O
      weatherCode: 61,
    },
  ],
};

describe("WeatherDetailsContent wind-rose sector click to forecast filtering", () => {
  afterEach(() => {
    cleanup();
  });

  it("filters and highlights Forecast48h statistics when clicking .wind-rose-sector and clears on second click", () => {
    render(
      <WeatherDetailsContent
        location={{ name: "Amsterdam", latitude: 52.3702, longitude: 4.8952 }}
        forecast={TEST_FORECAST}
        loading={false}
        error={null}
        stale={false}
        stationData={null}
        stationNotice={null}
        showInitialLoadOverlay={false}
        forecastLayout="panel"
      />,
    );

    // Initially unfiltered
    expect(screen.queryByTestId("forecast-wind-sector-stats")).toBeNull();

    // Click the NW .wind-rose-sector SVG group
    const nwSector = screen.getByTestId("wind-rose-petal-NW");
    fireEvent.click(nwSector);

    expect(nwSector.getAttribute("data-selected")).toBe("true");
    expect(nwSector.getAttribute("aria-pressed")).toBe("true");

    const statsPanel = screen.getByTestId("forecast-wind-sector-stats");
    expect(statsPanel.getAttribute("data-sector")).toBe("NW");
    expect(statsPanel.textContent).toContain("Wind uit Noordwest (NW)");
    expect(statsPanel.textContent).toContain("2 van 4 uren (50%)");
    expect(statsPanel.textContent).toContain("42 km/u");

    // Forecast table is filtered to only the 2 NW hours and 1 NW day
    expect(screen.getAllByTestId("forecast-hour-wind")).toHaveLength(2);
    expect(screen.queryByTestId("forecast-day-row-2026-12-24")).toBeTruthy();
    expect(screen.queryByTestId("forecast-day-row-2026-12-25")).toBeNull();

    // Clicking the same .wind-rose-sector again toggles the filter off
    fireEvent.click(nwSector);
    expect(nwSector.getAttribute("data-selected")).toBe("false");
    expect(screen.queryByTestId("forecast-wind-sector-stats")).toBeNull();
    expect(screen.queryByTestId("forecast-day-row-2026-12-25")).toBeTruthy();
  });

  it("renders the forecast card above the UV index card", () => {
    const forecastWithUv: WeatherForecastResponse = {
      ...TEST_FORECAST,
      uvIndex: {
        current: 1.2,
        clearSky: 1.8,
        maxToday: 2.1,
        maxTime: "13:00",
        time: "2026-12-23T12:00",
      },
    };

    render(
      <WeatherDetailsContent
        location={{ name: "Amsterdam", latitude: 52.3702, longitude: 4.8952 }}
        forecast={forecastWithUv}
        loading={false}
        error={null}
        stale={false}
        stationData={null}
        stationNotice={null}
        showInitialLoadOverlay={false}
        forecastLayout="panel"
      />,
    );

    const currentEl = screen.getByTestId("current-weather-card");
    const adviceEl = screen.getByTestId("outdoor-advice-bar");
    const forecastEl = screen.getByTestId("forecast-48h");
    const uvEl = screen.getByTestId("uv-index-card");

    expect(Boolean(currentEl.compareDocumentPosition(adviceEl) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(Boolean(adviceEl.compareDocumentPosition(forecastEl) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(Boolean(forecastEl.compareDocumentPosition(uvEl) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);

    // Quick nav renders in panel layout and updates active tab on click
    expect(screen.getByTestId("panel-quick-nav")).toBeTruthy();
    const uvWindTab = screen.getByTestId("panel-quick-nav-uv-wind");
    fireEvent.click(uvWindTab);
    expect(uvWindTab.getAttribute("data-active")).toBe("true");
  });
});



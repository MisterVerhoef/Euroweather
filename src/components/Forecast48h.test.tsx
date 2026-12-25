import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { WeatherForecastResponse } from "@/lib/weather/types";

import { Forecast48h } from "./Forecast48h";

const SAMPLE_FORECAST: WeatherForecastResponse = {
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
    weatherCode: 1,
    cloudCover: 25,
    windSpeed10m: 15,
    windDirection10m: 220,
    isDay: true,
  },
  hourly: [
    {
      time: "2026-12-23T12:00",
      temperature2m: 9,
      precipitation: 0,
      weatherCode: 0,
      cloudCover: 10,
      windSpeed10m: 12,
      windDirection10m: 210,
      isDay: true,
    },
    {
      time: "2026-12-23T13:00",
      temperature2m: 9,
      precipitation: 0.4,
      weatherCode: 61,
      cloudCover: 85,
      windSpeed10m: 14,
      windDirection10m: 220,
      isDay: true,
    },
    {
      time: "2026-12-23T14:00",
      temperature2m: 8,
      precipitation: 0,
      weatherCode: 3,
      cloudCover: 95,
      windSpeed10m: 16,
      windDirection10m: 225,
      isDay: true,
    },
    {
      time: "2026-12-23T15:00",
      temperature2m: 8,
      precipitation: 0.8,
      weatherCode: 63,
      cloudCover: 100,
      windSpeed10m: 18,
      windDirection10m: 230,
      isDay: true,
    },
  ],
  daily: [
    {
      date: "2026-12-24",
      weatherCode: 3,
      temperatureMax: 10,
      temperatureMin: 4,
      precipitationSum: 0,
      windSpeedMax: 20,
      windDirectionDominant: 240,
    },
    {
      date: "2026-12-25",
      weatherCode: 61,
      temperatureMax: 8,
      temperatureMin: 3,
      precipitationSum: 4.2,
      windSpeedMax: 26,
      windDirectionDominant: 250,
    },
  ],
};

describe("Forecast48h icon entrance animations", () => {
  afterEach(() => {
    cleanup();
  });

  it("applies monotonically staggered CSS delays and motion variants to hourly and daily icons", () => {
    render(<Forecast48h forecast={SAMPLE_FORECAST} layout="panel" />);

    const icons = screen.getAllByTestId("forecast-icon-enter");
    // 2 three-hour slots (12:00, 15:00) + 2 daily rows (Dec 24, Dec 25)
    expect(icons).toHaveLength(4);

    expect(icons[0]!.getAttribute("data-motion-variant")).toBe("sky");
    expect(icons[0]!.style.getPropertyValue("--forecast-icon-delay")).toBe("0ms");

    expect(icons[1]!.getAttribute("data-motion-variant")).toBe("precipitation");
    expect(icons[1]!.style.getPropertyValue("--forecast-icon-delay")).toBe("28ms");

    expect(icons[2]!.getAttribute("data-motion-variant")).toBe("atmospheric");
    expect(icons[2]!.style.getPropertyValue("--forecast-icon-delay")).toBe("56ms");

    expect(icons[3]!.getAttribute("data-motion-variant")).toBe("precipitation");
    expect(icons[3]!.style.getPropertyValue("--forecast-icon-delay")).toBe("84ms");
  });

  it("recomputes staggered entrance delays cleanly when expanding to all hours", () => {
    render(<Forecast48h forecast={SAMPLE_FORECAST} layout="panel" />);

    fireEvent.click(screen.getByTestId("forecast-hour-toggle"));

    const icons = screen.getAllByTestId("forecast-icon-enter");
    // 4 hourly rows + 2 daily rows
    expect(icons).toHaveLength(6);
    expect(icons.map((el) => el.style.getPropertyValue("--forecast-icon-delay"))).toEqual([
      "0ms",
      "28ms",
      "56ms",
      "84ms",
      "112ms",
      "140ms",
    ]);
  });
});

describe("Forecast48h wind sector filtering & highlighting", () => {
  afterEach(() => {
    cleanup();
  });

  it("filters hourly and daily rows, highlights chart bands, and renders sector stats", () => {
    const forecastWithMixedWind: WeatherForecastResponse = {
      ...SAMPLE_FORECAST,
      hourly: [
        { ...SAMPLE_FORECAST.hourly[0]!, windSpeed10m: 20, windDirection10m: 225 }, // ZW
        { ...SAMPLE_FORECAST.hourly[1]!, windSpeed10m: 38, windDirection10m: 230 }, // ZW
        { ...SAMPLE_FORECAST.hourly[2]!, windSpeed10m: 16, windDirection10m: 270 }, // W
        { ...SAMPLE_FORECAST.hourly[3]!, windSpeed10m: 24, windDirection10m: 315 }, // NW
      ],
      daily: [
        { ...SAMPLE_FORECAST.daily![0]!, windSpeedMax: 28, windDirectionDominant: 225 }, // ZW
        { ...SAMPLE_FORECAST.daily![1]!, windSpeedMax: 22, windDirectionDominant: 90 }, // O
      ],
    };

    render(
      <Forecast48h
        forecast={forecastWithMixedWind}
        layout="panel"
        selectedWindSector="ZW"
      />,
    );

    const statsPanel = screen.getByTestId("forecast-wind-sector-stats");
    expect(statsPanel.getAttribute("data-sector")).toBe("ZW");
    expect(statsPanel.textContent).toContain("Wind uit Zuidwest (ZW)");
    expect(statsPanel.textContent).toContain("2 van 4 uren (50%)");
    expect(statsPanel.textContent).toContain("1 dag");

    // Filtered mode is active by default: only the 2 matching ZW hours & 1 matching ZW day appear
    const windCells = screen.getAllByTestId("forecast-hour-wind");
    expect(windCells).toHaveLength(2);
    expect(windCells.every((el) => el.getAttribute("data-wind-sector-highlight") === "true")).toBe(true);
    expect(screen.queryByTestId("forecast-day-row-2026-12-24")).toBeTruthy();
    expect(screen.queryByTestId("forecast-day-row-2026-12-25")).toBeNull();

    // Chart highlights the 2 matching hourly slots
    expect(screen.getAllByTestId("forecast-chart-sector-band")).toHaveLength(2);

    // Switch to "Markeer alle" mode: shows all rows, highlighting matches and dimming non-matches
    fireEvent.click(screen.getByTestId("forecast-wind-mode-highlight"));
    expect(screen.getByTestId("forecast-day-row-2026-12-24").getAttribute("data-wind-sector-match")).toBe("true");
    expect(screen.getByTestId("forecast-day-row-2026-12-25").getAttribute("data-wind-sector-dimmed")).toBe("true");
  });

  it("renders a clean empty state with reset action when selected sector has no matching forecast entries", () => {
    let cleared = false;
    render(
      <Forecast48h
        forecast={SAMPLE_FORECAST}
        layout="panel"
        selectedWindSector="N"
        onClearWindSector={() => {
          cleared = true;
        }}
      />,
    );

    expect(screen.getByTestId("forecast-wind-filter-empty")).toBeTruthy();
    fireEvent.click(screen.getByTestId("forecast-wind-filter-empty-reset"));
    expect(cleared).toBe(true);
  });

  it("starts today's forecast one hour back from the current hour in both compact and expanded views", () => {
    const fullMorningForecast: WeatherForecastResponse = {
      ...SAMPLE_FORECAST,
      current: {
        ...SAMPLE_FORECAST.current,
        time: "2026-12-23T12:20",
      },
      hourly: [
        { ...SAMPLE_FORECAST.hourly[0]!, time: "2026-12-23T09:00" },
        { ...SAMPLE_FORECAST.hourly[0]!, time: "2026-12-23T10:00" },
        { ...SAMPLE_FORECAST.hourly[0]!, time: "2026-12-23T11:00" },
        { ...SAMPLE_FORECAST.hourly[0]!, time: "2026-12-23T12:00" },
        { ...SAMPLE_FORECAST.hourly[0]!, time: "2026-12-23T13:00" },
        { ...SAMPLE_FORECAST.hourly[0]!, time: "2026-12-23T15:00" },
      ],
    };

    render(<Forecast48h forecast={fullMorningForecast} layout="panel" />);

    const tableText = screen.getByTestId("forecast-table").textContent ?? "";
    expect(tableText).not.toContain("09:00");
    expect(tableText).not.toContain("10:00");
    expect(tableText).toContain("11:00");
    expect(tableText).toContain("12:00");
    expect(tableText).toContain("15:00");
    expect(tableText.indexOf("11:00")).toBeLessThan(tableText.indexOf("12:00"));
    expect(screen.getByTestId("forecast-current-hour-label").textContent).toBe("Nu");
  });

  it("collapses long-range daily rows to 5 days by default and expands on toggle", () => {
    const sevenDays = Array.from({ length: 7 }, (_, i) => ({
      date: `2026-12-${String(24 + i).padStart(2, "0")}`,
      weatherCode: 3,
      temperatureMax: 9,
      temperatureMin: 4,
      precipitationSum: 0,
      windSpeedMax: 20,
      windDirectionDominant: 240,
    }));

    render(
      <Forecast48h
        forecast={{ ...SAMPLE_FORECAST, daily: sevenDays }}
        layout="panel"
      />,
    );

    expect(screen.queryByTestId("forecast-day-row-2026-12-28")).toBeTruthy();
    expect(screen.queryByTestId("forecast-day-row-2026-12-29")).toBeNull();

    const toggle = screen.getByTestId("forecast-days-toggle");
    expect(toggle.textContent).toContain("Toon alle 7 dagen");
    fireEvent.click(toggle);

    expect(screen.queryByTestId("forecast-day-row-2026-12-29")).toBeTruthy();
    expect(screen.queryByTestId("forecast-day-row-2026-12-30")).toBeTruthy();
    expect(toggle.textContent).toContain("Toon minder dagen");
  });
});




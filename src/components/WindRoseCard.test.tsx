import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { WeatherForecastResponse } from "@/lib/weather/types";

import { WindRoseCard } from "./WindRoseCard";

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
  modelSwitchAt: "2026-12-26T00:00",
  current: {
    time: "2026-12-23T12:00",
    temperature2m: 9,
    precipitation: 0,
    weatherCode: 3,
    cloudCover: 90,
    windSpeed10m: 24,
    windDirection10m: 225,
    isDay: true,
  },
  hourly: [
    {
      time: "2026-12-23T12:00",
      temperature2m: 9,
      precipitation: 0,
      weatherCode: 3,
      cloudCover: 90,
      windSpeed10m: 24,
      windDirection10m: 225, // ZW
      isDay: true,
    },
    {
      time: "2026-12-23T13:00",
      temperature2m: 9,
      precipitation: 0,
      weatherCode: 3,
      cloudCover: 90,
      windSpeed10m: 34,
      windDirection10m: 230, // ZW
      isDay: true,
    },
    {
      time: "2026-12-23T14:00",
      temperature2m: 8,
      precipitation: 0.2,
      weatherCode: 61,
      cloudCover: 95,
      windSpeed10m: 16,
      windDirection10m: 270, // W
      isDay: true,
    },
    {
      time: "2026-12-23T15:00",
      temperature2m: 8,
      precipitation: 0,
      weatherCode: 3,
      cloudCover: 80,
      windSpeed10m: 44,
      windDirection10m: 315, // NW
      isDay: true,
    },
  ],
  daily: [
    {
      date: "2026-12-24",
      temperatureMin: 4,
      temperatureMax: 9,
      precipitationSum: 0,
      windSpeedMax: 22,
      windDirectionDominant: 90, // O
      weatherCode: 3,
    },
    {
      date: "2026-12-25",
      temperatureMin: 3,
      temperatureMax: 8,
      precipitationSum: 1.5,
      windSpeedMax: 32,
      windDirectionDominant: 95, // O
      weatherCode: 61,
    },
  ],
};

describe("WindRoseCard", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders dominant sector summary, SVG rose, and lets users pin/reset a direction", () => {
    render(<WindRoseCard forecast={SAMPLE_FORECAST} />);

    expect(screen.getByTestId("wind-rose-card")).toBeTruthy();
    expect(screen.getByTestId("wind-rose-dominant").textContent).toContain("Zuidwest (ZW)");
    expect(screen.getByTestId("wind-rose-detail").getAttribute("data-sector")).toBe("ZW");

    // Pin NW via its accessible compass button
    const nwBtn = screen.getByTestId("wind-rose-sector-btn-NW");
    fireEvent.click(nwBtn);
    expect(nwBtn.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("wind-rose-detail").getAttribute("data-sector")).toBe("NW");
    expect(screen.getByTestId("wind-rose-detail").textContent).toContain("Noordwest (NW)");
    expect(screen.getByTestId("wind-rose-detail").textContent).toContain("44 km/u");

    // Reset pinned direction back to dominant
    fireEvent.click(screen.getByTestId("wind-rose-clear-selection"));
    expect(screen.getByTestId("wind-rose-detail").getAttribute("data-sector")).toBe("ZW");
  });

  it("switches between 48h and daily windows cleanly", () => {
    render(<WindRoseCard forecast={SAMPLE_FORECAST} />);

    fireEvent.click(screen.getByTestId("wind-rose-window-daily"));
    expect(screen.getByTestId("wind-rose-card").getAttribute("data-window")).toBe("daily");
    expect(screen.getByTestId("wind-rose-dominant").textContent).toContain("Oost (O)");
    expect(screen.getByTestId("wind-rose-detail").textContent).toContain("2 van 2 dagen");
  });

  it("sets hover, selection, and Beaufort glow color attributes on .wind-rose-sector", () => {
    render(<WindRoseCard forecast={SAMPLE_FORECAST} />);

    const nwPetal = screen.getByTestId("wind-rose-petal-NW");
    expect(nwPetal.getAttribute("data-hovered")).toBe("false");
    expect(nwPetal.style.getPropertyValue("--sector-glow-color")).toBe(
      "var(--wind-band-strong)",
    );

    fireEvent.mouseEnter(nwPetal);
    expect(nwPetal.getAttribute("data-hovered")).toBe("true");

    fireEvent.click(nwPetal);
    expect(nwPetal.getAttribute("data-selected")).toBe("true");

    fireEvent.mouseLeave(screen.getByTestId("wind-rose-svg"));
    expect(nwPetal.getAttribute("data-hovered")).toBe("false");
    expect(nwPetal.getAttribute("data-selected")).toBe("true");
  });
});

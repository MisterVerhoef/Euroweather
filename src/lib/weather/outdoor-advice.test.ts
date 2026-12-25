import { describe, expect, it } from "vitest";

import type { WeatherConditions, WeatherForecastResponse } from "./types";
import {
  buildOutdoorAdvice,
  findBestDryWindow,
  selectAdviceHours,
} from "./outdoor-advice";

function makeHour(
  time: string,
  overrides: Partial<WeatherConditions> = {},
): WeatherConditions {
  return {
    time,
    temperature2m: 12,
    precipitation: 0,
    windSpeed10m: 14, // Bft 3
    windDirection10m: 225, // ZW
    cloudCover: 45,
    weatherCode: 2,
    isDay: true,
    ...overrides,
  };
}

function makeForecast(
  hourly: WeatherConditions[],
  currentTime = "2026-06-15T12:15",
  uvIndex?: WeatherForecastResponse["uvIndex"],
): Pick<WeatherForecastResponse, "current" | "hourly" | "uvIndex"> {
  return {
    current: hourly[0] ? { ...hourly[0], time: currentTime } : makeHour(currentTime),
    hourly,
    uvIndex,
  };
}

describe("selectAdviceHours", () => {
  it("selects 4 forward slots starting from the floored current hour for 3h horizon", () => {
    const hours = [
      makeHour("2026-06-15T11:00"),
      makeHour("2026-06-15T12:00"),
      makeHour("2026-06-15T13:00"),
      makeHour("2026-06-15T14:00"),
      makeHour("2026-06-15T15:00"),
      makeHour("2026-06-15T16:00"),
    ];

    const selected = selectAdviceHours(hours, "2026-06-15T12:35", "3h");
    expect(selected.map((h) => h.time)).toEqual([
      "2026-06-15T12:00",
      "2026-06-15T13:00",
      "2026-06-15T14:00",
      "2026-06-15T15:00",
    ]);
  });

  it("selects remaining hours of today for today horizon", () => {
    const hours = [
      makeHour("2026-06-15T11:00"),
      makeHour("2026-06-15T12:00"),
      makeHour("2026-06-15T15:00"),
      makeHour("2026-06-15T18:00"),
      makeHour("2026-06-16T00:00"),
    ];

    const selected = selectAdviceHours(hours, "2026-06-15T12:10", "today");
    expect(selected.map((h) => h.time)).toEqual([
      "2026-06-15T12:00",
      "2026-06-15T15:00",
      "2026-06-15T18:00",
    ]);
  });
});

describe("findBestDryWindow", () => {
  it("finds the longest contiguous dry period", () => {
    const hours = [
      makeHour("2026-06-15T12:00", { precipitation: 0.4 }),
      makeHour("2026-06-15T13:00", { precipitation: 0 }),
      makeHour("2026-06-15T14:00", { precipitation: 0 }),
      makeHour("2026-06-15T15:00", { precipitation: 0 }),
      makeHour("2026-06-15T16:00", { precipitation: 0.8 }),
    ];

    expect(findBestDryWindow(hours)).toEqual({
      startClock: "13:00",
      endClock: "16:00",
      hoursCount: 3,
    });
  });

  it("returns null when every hour has precipitation", () => {
    const hours = [
      makeHour("2026-06-15T12:00", { precipitation: 0.3 }),
      makeHour("2026-06-15T13:00", { precipitation: 0.9 }),
    ];
    expect(findBestDryWindow(hours)).toBeNull();
  });
});

describe("buildOutdoorAdvice", () => {
  it("produces clear dry advice and UV cue when dry with high UV", () => {
    const forecast = makeForecast(
      [
        makeHour("2026-06-15T12:00", { temperature2m: 21, cloudCover: 20 }),
        makeHour("2026-06-15T13:00", { temperature2m: 22, cloudCover: 25 }),
        makeHour("2026-06-15T14:00", { temperature2m: 23, cloudCover: 20 }),
        makeHour("2026-06-15T15:00", { temperature2m: 22, cloudCover: 30 }),
      ],
      "2026-06-15T12:15",
      {
        current: 5.8,
        clearSky: 6.4,
        maxToday: 6.5,
        maxTime: "13:00",
        time: "2026-06-15T12:00",
      },
    );

    const summary = buildOutdoorAdvice(forecast, "3h");
    expect(summary).not.toBeNull();
    expect(summary!.headlineNl).toBe("Droog en zonnig de komende 3 uur");
    expect(summary!.signals.map((s) => s.statusNl)).toEqual([
      "Goed",
      "Prettig",
      "SPF 30+",
    ]);
  });

  it("detects incoming rain time and recommends rain gear", () => {
    const forecast = makeForecast(
      [
        makeHour("2026-06-15T12:00", { temperature2m: 11, precipitation: 0 }),
        makeHour("2026-06-15T13:00", { temperature2m: 11, precipitation: 0 }),
        makeHour("2026-06-15T14:00", { temperature2m: 10, precipitation: 0.6 }),
        makeHour("2026-06-15T15:00", { temperature2m: 9, precipitation: 1.8 }),
      ],
      "2026-06-15T12:10",
    );

    const summary = buildOutdoorAdvice(forecast, "3h");
    expect(summary).not.toBeNull();
    expect(summary!.headlineNl).toBe("Droog tot 14:00, daarna kans op stevige regen");
    expect(summary!.sublineNl).toContain("Beste droge venster 12:00–14:00");
    expect(summary!.signals[2]).toMatchObject({
      categoryNl: "Meenemen",
      statusNl: "Regenjas",
      detailNl: "Regen vanaf 14:00",
    });
  });

  it("flags difficult cycling conditions on strong wind (Bft 6+)", () => {
    const forecast = makeForecast(
      [
        makeHour("2026-06-15T12:00", { temperature2m: 8, windSpeed10m: 44, windDirection10m: 270 }),
        makeHour("2026-06-15T13:00", { temperature2m: 8, windSpeed10m: 46, windDirection10m: 270 }),
        makeHour("2026-06-15T14:00", { temperature2m: 7, windSpeed10m: 42, windDirection10m: 270 }),
      ],
      "2026-06-15T12:00",
    );

    const summary = buildOutdoorAdvice(forecast, "3h");
    expect(summary).not.toBeNull();
    expect(summary!.headlineNl).toContain("stevige wind (Bft 6 W)");
    expect(summary!.signals[0]).toMatchObject({
      categoryNl: "Fietsen",
      statusNl: "Lastig",
      tone: "warning",
    });
  });

  it("flags icy road caution when freezing with precipitation", () => {
    const forecast = makeForecast(
      [
        makeHour("2026-12-23T12:00", { temperature2m: 0, precipitation: 0.5 }),
        makeHour("2026-12-23T13:00", { temperature2m: 0, precipitation: 0.3 }),
      ],
      "2026-12-23T12:00",
    );

    const summary = buildOutdoorAdvice(forecast, "3h");
    expect(summary).not.toBeNull();
    expect(summary!.signals[0]).toMatchObject({
      statusNl: "Opletten",
      detailNl: "Kans op gladheid",
      tone: "warning",
    });
  });
});

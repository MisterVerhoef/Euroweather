import { describe, expect, it, vi } from "vitest";

import {
  daySeparatorLabel,
  filterForecastThreeHourSlots,
  formatHourlyClock,
  groupHourlyByDay,
  hourLocalDateKey,
  hourlyFromPreviousHour,
  takeNextHours,
  filterThreeHourSlots,
  isThreeHourSlot,
} from "./hourly";
import type { WeatherConditions } from "./types";

function hour(
  time: string,
  overrides: Partial<WeatherConditions> = {},
): WeatherConditions {
  return {
    time,
    temperature2m: 10,
    precipitation: 0,
    windSpeed10m: 10,
    windDirection10m: 180,
    cloudCover: 50,
    weatherCode: 3,
    ...overrides,
  };
}

describe("formatHourlyClock", () => {
  it("reads hh:mm from local ISO", () => {
    expect(formatHourlyClock("2026-11-19T08:30")).toBe("08:30");
  });
});

describe("hourLocalDateKey", () => {
  it("parses date prefix", () => {
    expect(hourLocalDateKey("2026-11-20T00:00")).toBe("2026-11-20");
  });
});

describe("daySeparatorLabel", () => {
  it("returns Vandaag and Morgen relative to reference", () => {
    const ref = new Date("2026-11-19T12:00:00Z");
    expect(daySeparatorLabel("2026-11-19", ref)).toBe("Vandaag");
    expect(daySeparatorLabel("2026-11-20", ref)).toBe("Morgen");
  });

  it("returns weekday for later days", () => {
    const ref = new Date("2026-11-19T12:00:00Z");
    const label = daySeparatorLabel("2026-11-21", ref);
    expect(label).not.toBe("Vandaag");
    expect(label).not.toBe("Morgen");
    expect(label.length).toBeGreaterThan(3);
  });
});

describe("takeNextHours", () => {
  it("caps at 48", () => {
    const list = Array.from({ length: 60 }, (_, i) =>
      hour(`2026-11-19T${String(i % 24).padStart(2, "0")}:00`),
    );
    expect(takeNextHours(list)).toHaveLength(48);
  });
});

describe("isThreeHourSlot", () => {
  it("keeps every third full hour", () => {
    expect(isThreeHourSlot("2026-11-19T00:00")).toBe(true);
    expect(isThreeHourSlot("2026-11-19T03:00")).toBe(true);
    expect(isThreeHourSlot("2026-11-19T01:00")).toBe(false);
  });

  it("filters 48 hours to 16 slots", () => {
    const hourly = Array.from({ length: 48 }, (_, i) => {
      const day = i < 24 ? "2026-11-19" : "2026-11-20";
      const h = i % 24;
      return hour(`${day}T${String(h).padStart(2, "0")}:00`);
    });
    expect(filterThreeHourSlots(hourly)).toHaveLength(16);
  });
});

describe("groupHourlyByDay", () => {
  it("groups consecutive hours by local date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-19T10:00:00Z"));

    const hourly = [
      hour("2026-11-19T22:00"),
      hour("2026-11-19T23:00"),
      hour("2026-11-20T00:00"),
      hour("2026-11-20T01:00"),
    ];

    const groups = groupHourlyByDay(hourly);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.dayLabel).toBe("Vandaag");
    expect(groups[0]?.hours).toHaveLength(2);
    expect(groups[1]?.dayLabel).toBe("Morgen");
    expect(groups[1]?.hours).toHaveLength(2);

    vi.useRealTimers();
  });
});

describe("hourlyFromPreviousHour", () => {
  const fullDay = Array.from({ length: 24 }, (_, i) =>
    hour(`2026-12-24T${String(i).padStart(2, "0")}:00`),
  );

  it("begins one hour back from the floored current hour", () => {
    const trimmed = hourlyFromPreviousHour(fullDay, "2026-12-24T12:25", 1);
    expect(trimmed[0]?.time).toBe("2026-12-24T11:00");
    expect(trimmed).toHaveLength(13);
  });

  it("clamps to 00:00 of the current day right after midnight", () => {
    const trimmed = hourlyFromPreviousHour(fullDay, "2026-12-24T00:15", 1);
    expect(trimmed[0]?.time).toBe("2026-12-24T00:00");
    expect(trimmed).toHaveLength(24);
  });
});

describe("filterForecastThreeHourSlots", () => {
  it("always keeps the first hour (one hour back) followed by regular 3-hour boundaries", () => {
    const slice = [
      hour("2026-12-24T11:00"),
      hour("2026-12-24T12:00"),
      hour("2026-12-24T13:00"),
      hour("2026-12-24T14:00"),
      hour("2026-12-24T15:00"),
    ];
    expect(filterForecastThreeHourSlots(slice).map((h) => h.time)).toEqual([
      "2026-12-24T11:00",
      "2026-12-24T12:00",
      "2026-12-24T15:00",
    ]);
  });
});
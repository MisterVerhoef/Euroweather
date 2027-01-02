import { describe, expect, it } from "vitest";

import { computeSunSchedule, formatDurationNl } from "./sun-schedule";
import type { DailyForecast } from "./types";

const BASE_DAY: DailyForecast = {
  date: "2026-12-25",
  temperatureMin: 4,
  temperatureMax: 9,
  precipitationSum: 0,
  windSpeedMax: 18,
  windDirectionDominant: 220,
  weatherCode: 2,
  sunrise: "2026-12-25T08:47",
  sunset: "2026-12-25T16:33",
};

describe("formatDurationNl", () => {
  it("formats hours and minutes cleanly in Dutch", () => {
    expect(formatDurationNl(45)).toBe("45 min");
    expect(formatDurationNl(120)).toBe("2u");
    expect(formatDurationNl(466)).toBe("7u 46m");
  });
});

describe("computeSunSchedule", () => {
  it("returns daylight progress and remaining daylight during the day", () => {
    const result = computeSunSchedule("2026-12-25T12:40", [BASE_DAY]);
    expect(result).not.toBeNull();
    expect(result?.sunriseClock).toBe("08:47");
    expect(result?.sunsetClock).toBe("16:33");
    expect(result?.daylightDurationNl).toBe("7u 46m");
    expect(result?.phase).toBe("daylight");
    expect(result?.progress).toBeCloseTo(0.5, 2);
    expect(result?.statusNl).toBe("Nog 3u 53m daglicht");
  });

  it("handles before-sunrise times", () => {
    const result = computeSunSchedule("2026-12-25T07:17", [BASE_DAY]);
    expect(result?.phase).toBe("before-sunrise");
    expect(result?.progress).toBe(0);
    expect(result?.statusNl).toBe("Zon op over 1u 30m");
  });

  it("handles after-sunset times", () => {
    const result = computeSunSchedule("2026-12-25T19:00", [BASE_DAY]);
    expect(result?.phase).toBe("after-sunset");
    expect(result?.progress).toBe(1);
    expect(result?.statusNl).toBe("Zon onder · 7u 46m daglicht");
  });

  it("returns null when sunrise or sunset is absent", () => {
    const { sunrise: _sr, sunset: _ss, ...withoutSun } = BASE_DAY;
    void _sr;
    void _ss;
    expect(computeSunSchedule("2026-12-25T12:00", [withoutSun])).toBeNull();
    expect(computeSunSchedule("2026-12-25T12:00", [])).toBeNull();
  });

  it("returns null when daily is missing", () => {
    expect(computeSunSchedule("2026-12-25T12:00", undefined)).toBeNull();
    expect(computeSunSchedule("2026-12-25T12:00", null)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";

import {
  buildRainViewerTileUrl,
  mapRainViewerPayload,
  selectEuRadarFrameIndex,
  type EuRadarFrame,
} from "./rainviewer";

describe("RainViewer European radar mapping", () => {
  it("builds Universal Blue tile URLs", () => {
    expect(
      buildRainViewerTileUrl("https://tilecache.rainviewer.com/", "/v2/radar/1700000000"),
    ).toBe("https://tilecache.rainviewer.com/v2/radar/1700000000/256/{z}/{x}/{y}/2/1_1.png");
  });

  it("caps past frames to the last 1 hour and keeps positive nowcast lead minutes", () => {
    const latest = 1_700_007_200; // 2 hours past epoch anchor
    const mapped = mapRainViewerPayload(
      {
        host: "https://tilecache.rainviewer.com",
        radar: {
          past: [
            { time: latest - 7200, path: "/v2/radar/old" },
            { time: latest - 3600, path: "/v2/radar/m60" },
            { time: latest - 1800, path: "/v2/radar/m30" },
            { time: latest, path: "/v2/radar/now" },
          ],
          nowcast: [
            { time: latest + 600, path: "/v2/radar/p10" },
            { time: latest + 1200, path: "/v2/radar/p20" },
          ],
        },
      },
      "2026-01-01T12:00:00Z",
    );

    expect(mapped).not.toBeNull();
    const observations = mapped!.frames.filter((f) => f.phase === "observation");
    const forecasts = mapped!.frames.filter((f) => f.phase === "forecast");
    expect(observations).toHaveLength(3);
    expect(observations[0]!.tileUrl).toContain("/v2/radar/m60/");
    expect(forecasts).toHaveLength(2);
    expect(forecasts.map((f) => f.leadMinutes)).toEqual([10, 20]);
    expect(mapped!.defaultTime).toBe(observations[2]!.time);
  });

  it("selects the closest European radar frame and keeps latest observation visible during forecast steps", () => {
    const frames: EuRadarFrame[] = [
      {
        time: "2026-01-01T11:30:00Z",
        tileUrl: "https://tilecache.rainviewer.com/a/256/{z}/{x}/{y}/2/1_1.png",
        phase: "observation",
        leadMinutes: null,
      },
      {
        time: "2026-01-01T11:40:00Z",
        tileUrl: "https://tilecache.rainviewer.com/b/256/{z}/{x}/{y}/2/1_1.png",
        phase: "observation",
        leadMinutes: null,
      },
      {
        time: "2026-01-01T11:50:00Z",
        tileUrl: "https://tilecache.rainviewer.com/c/256/{z}/{x}/{y}/2/1_1.png",
        phase: "observation",
        leadMinutes: null,
      },
    ];

    expect(selectEuRadarFrameIndex([], "2026-01-01T11:40:00Z")).toBe(-1);
    expect(selectEuRadarFrameIndex(frames, "2026-01-01T11:40:00Z")).toBe(1);
    expect(selectEuRadarFrameIndex(frames, "2026-01-01T11:36:00Z")).toBe(1);
    expect(selectEuRadarFrameIndex(frames, "2026-01-01T13:15:00Z")).toBe(2);
    expect(selectEuRadarFrameIndex(frames, null, "2026-01-01T11:40:00Z")).toBe(1);
    expect(selectEuRadarFrameIndex(frames, null)).toBe(2);
  });
});

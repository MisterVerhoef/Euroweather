import { describe, expect, it } from "vitest";

import {
  rgbaBufferHasPrecipitation,
  shouldPulseRadarPlayhead,
} from "./frame-precipitation";

describe("rgbaBufferHasPrecipitation", () => {
  it("returns false for fully transparent or near-white background pixels", () => {
    const empty = new Uint8ClampedArray([
      0, 0, 0, 0,
      255, 255, 255, 255,
      210, 212, 214, 255,
      10, 120, 220, 25, // alpha < 40 ignored
    ]);
    expect(rgbaBufferHasPrecipitation(empty)).toBe(false);
  });

  it("returns true when a colored precipitation echo pixel is present", () => {
    const withRain = new Uint8ClampedArray([
      0, 0, 0, 0,
      64, 168, 240, 190,
      255, 255, 255, 255,
    ]);
    expect(rgbaBufferHasPrecipitation(withRain)).toBe(true);
  });
});

describe("shouldPulseRadarPlayhead", () => {
  it("enables pulsing only when precipitation is detected and controls are active", () => {
    expect(
      shouldPulseRadarPlayhead({ precipitationDetected: true }),
    ).toBe(true);
    expect(
      shouldPulseRadarPlayhead({ precipitationDetected: false }),
    ).toBe(false);
    expect(
      shouldPulseRadarPlayhead({ precipitationDetected: true, disabled: true }),
    ).toBe(false);
    expect(
      shouldPulseRadarPlayhead({ precipitationDetected: true, scrubbing: true }),
    ).toBe(false);
    expect(
      shouldPulseRadarPlayhead({ precipitationDetected: true, reducedMotion: true }),
    ).toBe(false);
  });
});

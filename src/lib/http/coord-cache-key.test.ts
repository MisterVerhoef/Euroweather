import { describe, expect, it } from "vitest";

import { quantizeCoordForCache } from "./coord-cache-key";

describe("quantizeCoordForCache", () => {
  it("rounds nearby GPS coordinates onto a shared 2-decimal CDN cache key", () => {
    expect(quantizeCoordForCache(51.874418)).toBe("51.87");
    expect(quantizeCoordForCache(51.871204)).toBe("51.87");
    expect(quantizeCoordForCache(5.078941)).toBe("5.08");
  });

  it("normalizes negative zero so cache keys never diverge", () => {
    expect(quantizeCoordForCache(-0.001)).toBe("0.00");
    expect(quantizeCoordForCache(0.001)).toBe("0.00");
  });

  it("supports custom decimal precision", () => {
    expect(quantizeCoordForCache(52.370216, 3)).toBe("52.370");
  });
});

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { UvIndexCard } from "./UvIndexCard";

describe("UvIndexCard", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders nothing when uvIndex is absent", () => {
    const { container } = render(<UvIndexCard uvIndex={undefined} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders low UV index with Dutch label, advice, peak, and meter attributes", () => {
    render(
      <UvIndexCard
        uvIndex={{
          current: 0.4,
          clearSky: 0.5,
          maxToday: 1.5,
          maxTime: "13:00",
          time: "2026-12-23T11:00",
        }}
      />,
    );

    const card = screen.getByTestId("uv-index-card");
    expect(card.getAttribute("data-uv-level")).toBe("low");
    expect(screen.getByTestId("uv-index-value").textContent).toBe("0,4");
    expect(screen.getByTestId("uv-index-label").textContent).toContain("Laag");
    expect(screen.getByTestId("uv-index-peak").textContent).toContain("1,5");
    expect(screen.getByTestId("uv-index-peak").textContent).toContain("om 13:00");
    expect(screen.getByTestId("uv-index-advice").textContent).toContain(
      "Geen zonbescherming nodig.",
    );
    expect(screen.queryByTestId("uv-index-clearsky")).toBeNull();
    expect(screen.getByTestId("uv-index-peak-marker")).toBeTruthy();

    const meter = screen.getByTestId("uv-index-meter");
    expect(meter.getAttribute("role")).toBe("meter");
    expect(meter.getAttribute("aria-valuemin")).toBe("0");
    expect(meter.getAttribute("aria-valuemax")).toBe("11");
    expect(meter.getAttribute("aria-valuenow")).toBe("0.4");
    expect(meter.getAttribute("aria-valuetext")).toBe("0,4, Laag");
  });

  it("renders high UV index with clear-sky comparison when cloud attenuates UV", () => {
    render(
      <UvIndexCard
        uvIndex={{
          current: 6.2,
          clearSky: 7.4,
          maxToday: 6.3,
          maxTime: "13:00",
          time: "2026-07-01T13:00",
        }}
      />,
    );

    expect(screen.getByTestId("uv-index-card").getAttribute("data-uv-level")).toBe("high");
    expect(screen.getByTestId("uv-index-label").textContent).toContain("Hoog");
    expect(screen.getByTestId("uv-index-clearsky").textContent).toContain("Onbewolkt 7,4");
    expect(screen.queryByTestId("uv-index-peak-marker")).toBeNull();
  });

  it("omits peak time cleanly when maxTime is null", () => {
    render(
      <UvIndexCard
        uvIndex={{
          current: 0,
          clearSky: 0,
          maxToday: 0,
          maxTime: null,
          time: "2026-12-23T18:00",
        }}
      />,
    );

    expect(screen.getByTestId("uv-index-peak").textContent).toBe("0,0");
  });
});

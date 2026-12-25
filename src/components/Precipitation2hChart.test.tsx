import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Precipitation2hChart } from "./Precipitation2hChart";

afterEach(() => {
  cleanup();
});

describe("Precipitation2hChart", () => {
  it("renders a wet 2-hour precipitation chart with area fill, summary, and keyboard scrubbing", () => {
    const view = render(
      <Precipitation2hChart
        forecast={{
          precipitation2h: [
            { time: "2026-12-23T16:00", precipitationMm: 0 },
            { time: "2026-12-23T16:15", precipitationMm: 0.2 },
            { time: "2026-12-23T16:30", precipitationMm: 0.5 },
            { time: "2026-12-23T16:45", precipitationMm: 0.3 },
            { time: "2026-12-23T17:00", precipitationMm: 0 },
          ],
          hourly: [],
        }}
      />,
    );

    const card = view.getByTestId("precip-2h-card");
    expect(card.dataset.precipState).toBe("wet");
    expect(view.getByTestId("precip-2h-summary").textContent).toBe(
      "Matige regen verwacht · 1,0 mm",
    );
    expect(view.getByTestId("precip-2h-area")).toBeDefined();

    const region = view.getByRole("region", { name: /Neerslaggrafiek/i });
    fireEvent.keyDown(region, { key: "ArrowRight" });
    expect(view.getByTestId("precip-2h-readout").textContent).toContain("16:00");
    fireEvent.keyDown(region, { key: "ArrowRight" });
    fireEvent.keyDown(region, { key: "ArrowRight" });
    expect(view.getByTestId("precip-2h-readout").textContent).toContain("16:30");
    expect(view.getByTestId("precip-2h-readout").textContent).toContain("2,0 mm/u");
  });

  it("renders a calm dry state without an error or empty gap", () => {
    const view = render(
      <Precipitation2hChart
        forecast={{
          precipitation2h: [
            { time: "2026-12-23T16:00", precipitationMm: 0 },
            { time: "2026-12-23T16:15", precipitationMm: 0 },
            { time: "2026-12-23T16:30", precipitationMm: 0 },
          ],
          hourly: [],
        }}
      />,
    );

    expect(view.getByTestId("precip-2h-card").dataset.precipState).toBe("dry");
    expect(view.getByTestId("precip-2h-summary").textContent).toBe(
      "Droog de komende 2 uur",
    );
    expect(view.queryByTestId("precip-2h-area")).toBeNull();
  });
});

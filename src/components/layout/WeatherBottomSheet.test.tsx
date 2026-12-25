import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { WeatherBottomSheet } from "./WeatherBottomSheet";

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

describe("WeatherBottomSheet", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders only the grab handle and peek card in peek mode (no floating Meer weer button)", () => {
    render(
      <WeatherBottomSheet
        snap="peek"
        onSnapChange={vi.fn()}
        onLayoutSettled={vi.fn()}
        placeName="Heukelum"
        peek={<div data-testid="mock-peek">Peek card</div>}
        onVisibleHeightChange={vi.fn()}
      >
        <div data-testid="mock-body">Details body</div>
      </WeatherBottomSheet>,
    );

    expect(screen.getByTestId("weather-sheet-handle")).toBeTruthy();
    expect(screen.getByTestId("mock-peek")).toBeTruthy();
    expect(screen.queryByTestId("weather-sheet-header")).toBeNull();
    expect(screen.queryByTestId("mock-body")).toBeNull();
    expect(screen.queryByText("Meer weer")).toBeNull();
  });

  it("shows sticky place header with Kaart button in expanded mode and collapses on click or Escape", () => {
    const onSnapChange = vi.fn();
    render(
      <WeatherBottomSheet
        snap="expanded"
        onSnapChange={onSnapChange}
        onLayoutSettled={vi.fn()}
        placeName="Heukelum"
        peek={<div data-testid="mock-peek">Peek card</div>}
        onVisibleHeightChange={vi.fn()}
      >
        <div data-testid="mock-body">Details body</div>
      </WeatherBottomSheet>,
    );

    const header = screen.getByTestId("weather-sheet-header");
    expect(header.textContent).toContain("Weer · Heukelum");
    expect(screen.getByTestId("mock-body")).toBeTruthy();

    fireEvent.click(screen.getByTestId("weather-sheet-expand"));
    expect(onSnapChange).toHaveBeenCalledWith("peek");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onSnapChange).toHaveBeenCalledTimes(2);
  });
});

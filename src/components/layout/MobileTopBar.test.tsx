import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MobileTopBar } from "./MobileTopBar";

function renderBar(overrides?: Partial<Parameters<typeof MobileTopBar>[0]>) {
  const props: Parameters<typeof MobileTopBar>[0] = {
    location: { name: "Heukelum", latitude: 51.8744, longitude: 5.0789 },
    region: "nl",
    loading: false,
    searching: false,
    favorites: [],
    inputRef: createRef<HTMLInputElement>(),
    onOpenSearch: vi.fn(),
    onCloseSearch: vi.fn(),
    onSelectLocation: vi.fn(),
    onSelectFavorite: vi.fn(),
    onRemoveFavorite: vi.fn(),
    onUndoRemoveFavorite: vi.fn(),
    onRegionChange: vi.fn(),
    onToggleFavorite: vi.fn(),
    onShare: vi.fn(),
    onGeoResult: vi.fn(),
    onGeoError: vi.fn(),
    ...overrides,
  };
  return { ...render(<MobileTopBar {...props} />), props };
}

describe("MobileTopBar", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders full place name with tap-to-search and keeps secondary actions inside the menu", () => {
    const { props } = renderBar();

    expect(screen.getByTestId("top-panel-place").textContent).toBe("Heukelum");
    expect(screen.queryByTestId("mobile-action-menu")).toBeNull();

    fireEvent.click(screen.getByTestId("top-panel-search"));
    expect(props.onOpenSearch).toHaveBeenCalledTimes(1);
  });

  it("opens the action menu with region switcher, favorite, share, and theme, and closes on Escape", () => {
    const { props } = renderBar();

    fireEvent.click(screen.getByTestId("mobile-menu-toggle"));
    const menu = screen.getByTestId("mobile-action-menu");
    expect(menu).toBeTruthy();
    expect(screen.getByTestId("region-nl")).toBeTruthy();
    expect(screen.getByTestId("region-eu")).toBeTruthy();
    expect(screen.getByTestId("favorite-toggle")).toBeTruthy();
    expect(screen.getByTestId("share-link")).toBeTruthy();

    fireEvent.click(screen.getByTestId("region-eu"));
    expect(props.onRegionChange).toHaveBeenCalledWith("eu");
    expect(screen.queryByTestId("mobile-action-menu")).toBeNull();

    fireEvent.click(screen.getByTestId("mobile-menu-toggle"));
    expect(screen.getByTestId("mobile-action-menu")).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("mobile-action-menu")).toBeNull();
  });

  it("shows search input and close button when searching is active", () => {
    const { props } = renderBar({ searching: true });

    expect(screen.getByTestId("mobile-search-row")).toBeTruthy();
    fireEvent.click(screen.getByTestId("mobile-search-close"));
    expect(props.onCloseSearch).toHaveBeenCalledTimes(1);
  });
});

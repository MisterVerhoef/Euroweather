import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { favoriteWeatherKey, type FavoriteWeatherItem } from "@/lib/location/favorites-weather";
import { FavoritePlacesStrip } from "./FavoritePlacesStrip";

const FAVORITES = [
  { name: "Amsterdam", latitude: 52.3702, longitude: 4.8952 },
  { name: "Rotterdam", latitude: 51.9244, longitude: 4.4777 },
];

describe("FavoritePlacesStrip", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders nothing when there are no favorites", () => {
    const { container } = render(
      <FavoritePlacesStrip
        favorites={[]}
        activeLocation={null}
        weatherByKey={new Map()}
        onSelectFavorite={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders saved favorites with live temperatures and selects on click", () => {
    const onSelectFavorite = vi.fn();
    const weatherByKey = new Map<string, FavoriteWeatherItem>([
      [
        favoriteWeatherKey(52.3702, 4.8952),
        {
          key: favoriteWeatherKey(52.3702, 4.8952),
          temperature2m: 11.4,
          weatherCode: 2,
          isDay: true,
        },
      ],
      [
        favoriteWeatherKey(51.9244, 4.4777),
        {
          key: favoriteWeatherKey(51.9244, 4.4777),
          temperature2m: 9.6,
          weatherCode: 61,
          isDay: true,
        },
      ],
    ]);

    render(
      <FavoritePlacesStrip
        favorites={FAVORITES}
        activeLocation={FAVORITES[0]}
        weatherByKey={weatherByKey}
        onSelectFavorite={onSelectFavorite}
      />,
    );

    const chips = screen.getAllByTestId("favorite-place-chip");
    expect(chips).toHaveLength(2);
    expect(chips[0]?.getAttribute("aria-pressed")).toBe("true");
    expect(chips[0]?.textContent).toContain("Amsterdam");
    expect(chips[0]?.textContent).toContain("11°");
    expect(chips[1]?.textContent).toContain("Rotterdam");
    expect(chips[1]?.textContent).toContain("10°");

    fireEvent.click(chips[1]!);
    expect(onSelectFavorite).toHaveBeenCalledWith(FAVORITES[1]);
  });

  it("offers quick-save when active location is not yet in favorites", () => {
    const onSaveCurrent = vi.fn();
    render(
      <FavoritePlacesStrip
        favorites={FAVORITES}
        activeLocation={{ name: "Utrecht", latitude: 52.0907, longitude: 5.1214 }}
        weatherByKey={new Map()}
        onSelectFavorite={vi.fn()}
        onSaveCurrent={onSaveCurrent}
      />,
    );

    const addBtn = screen.getByTestId("favorite-strip-add-current");
    expect(addBtn.textContent).toContain("Bewaar Utrecht");
    fireEvent.click(addBtn);
    expect(onSaveCurrent).toHaveBeenCalledTimes(1);
  });
});

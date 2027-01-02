import { expect, test, type Locator, type Page } from "@playwright/test";

import { RADAR_FRAME_URL_VERSION } from "../src/lib/radar/frame-data-cache";
import {
  ensureWeatherDetailsVisible,
  openAmsterdamOnMap,
  registerBaselineMocks,
  visibleWeatherScope,
} from "./helpers/weather-mocks";

const RADAR_KEY = "knmi-weer:radar-bar-collapsed";

async function expectTapTarget(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box, "tap target is laid out").not.toBeNull();
  expect(Math.round(box!.width)).toBeGreaterThanOrEqual(44);
  expect(Math.round(box!.height)).toBeGreaterThanOrEqual(44);
}

async function heightOf(locator: Locator) {
  const box = await locator.boundingBox();
  return box?.height ?? 0;
}

async function storedFlag(page: Page, key: string) {
  return page.evaluate((name) => window.localStorage.getItem(name), key);
}

test.describe("collapsible mobile chrome (390 px)", () => {
  // The real first visit: nothing stored, so the mobile default applies.
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(({ }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "mobile layout only");
  });

  test("starts collapsed: compact top bar + smart radar bar take ≤20% of the screen", async ({
    page,
  }) => {
    const geocodeQueries: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname === "/api/locations") {
        geocodeQueries.push(url.searchParams.get("q") ?? "");
      }
    });
    await openAmsterdamOnMap(page);

    const top = page.getByTestId("map-search-overlay");
    await expect(page.getByTestId("top-panel-compact")).toBeVisible();
    await expect(page.getByTestId("top-panel-place")).toHaveText("Amsterdam");
    await expect(page.getByTestId("location-search-input")).toHaveCount(0);
    await expect(page.locator(".map-first-brand__title")).toBeHidden();
    // Compact bar: search trigger + menu button, both full tap targets; the
    // action menu stays closed until the menu button is used.
    const searchTrigger = page.getByTestId("top-panel-search");
    await expect(searchTrigger).toBeVisible();
    await expectTapTarget(searchTrigger);
    const menuToggle = page.getByTestId("mobile-menu-toggle");
    await expect(menuToggle).toBeVisible();
    await expect(menuToggle).toHaveAttribute("aria-expanded", "false");
    await expectTapTarget(menuToggle);
    await expect(page.getByTestId("mobile-action-menu")).toHaveCount(0);

    const chrome = page.getByTestId("rain-radar-chrome");
    // Smart radar bar: the layers panel is closed, but play, slider and the
    // clock are always part of the bar.
    await expect(chrome).toHaveAttribute("data-collapsed", "true");
    await expect(page.getByTestId("mobile-radar-layers-panel")).toHaveCount(0);
    const radarToggle = page.getByTestId("rain-radar-bar-toggle");
    await expect(radarToggle).toBeVisible();
    await expect(radarToggle).toHaveAttribute("aria-expanded", "false");
    await expect(radarToggle).toHaveAttribute(
      "aria-controls",
      "rain-radar-mobile-layers",
    );
    await expectTapTarget(radarToggle);
    await expect(page.getByTestId("rain-radar-play")).toBeVisible();
    await expect(page.getByTestId("rain-radar-slider")).toBeVisible();
    await expect(page.getByTestId("rain-radar-clock")).toHaveText(/\d{2}:\d{2}/);

    const viewport = page.viewportSize()!;
    const covered = (await heightOf(top)) + (await heightOf(chrome));
    expect(covered / viewport.height).toBeLessThanOrEqual(0.2);

    // The prefilled place name (URL `naam`) is never geocoded.
    await expect(page.getByText(/Geen plaats gevonden/)).toHaveCount(0);
    expect(geocodeQueries).toEqual([]);
  });

  test("toggles with the keyboard and remembers the state after reload", async ({ page }) => {
    await openAmsterdamOnMap(page);

    // Top bar: the search trigger opens the search field from the keyboard;
    // the close button folds back to the compact bar. (The old
    // top-panel-toggle no longer exists.)
    const searchTrigger = page.getByTestId("top-panel-search");
    await searchTrigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("location-search-input")).toBeVisible();
    await expect(page.getByTestId("mobile-search-close")).toBeVisible();
    await page.getByTestId("mobile-search-close").click();
    await expect(page.getByTestId("top-panel-compact")).toBeVisible();
    await expect(page.getByTestId("location-search-input")).toHaveCount(0);

    // Radar bar: the layers toggle opens the layers panel from the keyboard.
    const radarToggle = page.getByTestId("rain-radar-bar-toggle");
    await radarToggle.focus();
    await page.keyboard.press("Space");
    await expect(page.getByTestId("mobile-radar-layers-panel")).toBeVisible();
    await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute(
      "data-collapsed",
      "false",
    );
    await expect(radarToggle).toHaveAttribute("aria-expanded", "true");
    await expectTapTarget(radarToggle);
    // The radar bar preference (layers open) is still remembered.
    expect(await storedFlag(page, RADAR_KEY)).toBe("0");

    // Note: WeatherApp still derives `searching` from the persisted
    // knmi-weer:top-panel-collapsed flag, so an explicitly opened search
    // currently also survives a reload. This test only pins the visible
    // default: with the search closed, a reload shows the compact bar again.
    await page.reload();
    await expect(page.getByTestId("mobile-radar-layers-panel")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute(
      "data-collapsed",
      "false",
      { timeout: 15_000 },
    );
    await expect(page.getByTestId("top-panel-compact")).toBeVisible({
      timeout: 15_000,
    });

    // Closing the layers panel works too and survives a reload as well.
    await page.getByTestId("rain-radar-bar-toggle").click();
    await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute(
      "data-collapsed",
      "true",
    );
    await expect(page.getByTestId("mobile-radar-layers-panel")).toHaveCount(0);
    expect(await storedFlag(page, RADAR_KEY)).toBe("1");
    await page.reload();
    await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute(
      "data-collapsed",
      "true",
      { timeout: 15_000 },
    );
    await expect(page.getByTestId("top-panel-compact")).toBeVisible({
      timeout: 15_000,
    });
  });

  test("search icon opens the search, a new pick folds it back", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await page.route("**/api/locations?id=*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          location: {
            id: "wpl-test",
            name: "Amsterdam",
            label: "Amsterdam, Amsterdam, Noord-Holland",
            latitude: 52.37,
            longitude: 4.9,
          },
        }),
      }),
    );
    await page.getByTestId("top-panel-search").click();
    const input = page.getByTestId("location-search-input");
    await expect(input).toBeFocused();
    await input.fill("Amster");
    await page.getByRole("option").getByText("Amsterdam").first().click();
    await expect(page.getByTestId("top-panel-compact")).toBeVisible();
  });

  test("radar bar play button starts and pauses the animation", async ({ page }) => {
    await openAmsterdamOnMap(page);
    // The smart radar bar always shows the play button (the old mini bar with
    // rain-radar-mini-play is gone); play/pause toggles aria-pressed.
    const play = page.getByTestId("rain-radar-play");
    const initial = await play.getAttribute("aria-pressed");
    await play.click();
    await expect(play).toHaveAttribute(
      "aria-pressed",
      initial === "true" ? "false" : "true",
    );
    await play.click();
    await expect(play).toHaveAttribute("aria-pressed", initial ?? "false");
  });
});

test.describe("desktop chrome stays as it was", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(({ }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium", "desktop layout only");
  });

  test("no collapse toggles, full search and radar controls", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await expect(page.getByTestId("location-search-input")).toBeVisible();
    await expect(page.getByTestId("rain-radar-play")).toBeVisible();
    await expect(page.getByTestId("top-panel-toggle")).toHaveCount(0);
    await expect(page.getByTestId("rain-radar-bar-toggle")).toHaveCount(0);
    await expect(page.getByTestId("rain-radar-chrome")).not.toHaveAttribute(
      "data-collapsed",
      /.+/,
    );
  });
});

test.describe("'Mijn locatie' is used, not searched", () => {
  test.use({
    geolocation: { latitude: 52.09, longitude: 5.12 },
    permissions: ["geolocation"],
  });

  test("geolocation fills the field without a 'Geen plaats gevonden' error", async ({
    page,
  }) => {
    await registerBaselineMocks(page);
    const geocodeQueries: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname === "/api/locations") {
        geocodeQueries.push(url.searchParams.get("q") ?? "");
      }
    });
    await page.goto("/");
    await page.getByTestId("geolocation-button").first().click();
    await expect(page).toHaveURL(/naam=Mijn(\+|%20)locatie/, { timeout: 15_000 });
    await expect(page.getByTestId("location-search-input")).toHaveValue("Mijn locatie");
    // Give a debounced search time to (wrongly) fire.
    await page.waitForTimeout(800);
    await expect(page.getByText(/Geen plaats gevonden/)).toHaveCount(0);
    expect(geocodeQueries).toEqual([]);
  });
});

test.describe("wind in Beaufort", () => {
  test("cards and forecast show Bft with a description, never km/u", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await ensureWeatherDetailsVisible(page);
    const card = page.getByTestId("current-weather-card");
    await expect(card).toContainText(/Bft \d+ \((windstil|zwak|matig|vrij krachtig|krachtig|hard|stormachtig|storm|zware storm|zeer zware storm|orkaan)\)/);

    // Regel: wind wordt altijd in Beaufort getoond. km/u mag alleen als
    // aanvulling direct bij een Bft-waarde voorkomen — bewust zo in de
    // windroos en de windsector-statistieken ("Bft 3 (19 km/u)", daar
    // verwachten de unit tests km/u). De current-weather-card en de
    // uur-/dagrijen van de verwachting bevatten daarom geen km/u.
    await expect(card).not.toContainText("km/u");
    const scope = visibleWeatherScope(page);
    // De forecast-tabel (alle uur- en dagrijen) bevat geen km/u; de
    // sector-statistieken met km/u staan bewust buiten de tabel.
    await expect(scope.getByTestId("forecast-table")).not.toContainText("km/u");

    // Elke "km/u" op de pagina moet in de windroos-/sectorcontext staan
    // ([data-testid^=wind-rose] of forecast-wind-sector-stats), met "Bft" in
    // hetzelfde element of de directe ouder.
    const violations = await page.evaluate(() => {
      const bad: string[] = [];
      for (const el of Array.from(document.querySelectorAll("body *"))) {
        if (["SCRIPT", "STYLE", "NOSCRIPT"].includes(el.tagName)) {
          continue;
        }
        const text = el.textContent ?? "";
        if (!text.includes("km/u")) {
          continue;
        }
        // Alleen binnenste elementen beoordelen (een voorouder met een
        // km/u-kind wordt via dat kind al gecontroleerd).
        const childHasKmh = Array.from(el.children).some((child) =>
          (child.textContent ?? "").includes("km/u"),
        );
        if (childHasKmh) {
          continue;
        }
        const inWindContext = el.closest(
          '[data-testid^="wind-rose"], [data-testid="forecast-wind-sector-stats"]',
        );
        const bftNearby =
          text.includes("Bft") ||
          (el.parentElement?.textContent ?? "").includes("Bft");
        if (!inWindContext || !bftNearby) {
          bad.push(
            `${el.tagName}.${el.getAttribute("class") ?? ""} "${text.trim().slice(0, 80)}" ` +
              `(windcontext: ${Boolean(inWindContext)}, Bft nabij: ${bftNearby})`,
          );
        }
      }
      return bad;
    });
    expect(violations).toEqual([]);
  });
});

test.describe("radar frames load on every visit (data-cache regression)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  async function expectFrameLoaded(page: Page) {
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute("data-radar-frame", "loaded", {
      timeout: 45_000,
    });
    await expect(page.getByTestId("rain-radar-frame-error")).toHaveCount(0);
  }

  test("frames load twice in a row, bars collapsed and expanded", async ({ page }, testInfo) => {
    const frameRequests: string[] = [];
    page.on("request", (request) => {
      if (/\/api\/radar\/(forecast\/)?frame\?/.test(request.url())) {
        frameRequests.push(request.url());
      }
    });
    await openAmsterdamOnMap(page);
    await expectFrameLoaded(page);
    await page.reload();
    await expectFrameLoaded(page);

    if (testInfo.project.name === "mobile-chrome") {
      await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute("data-collapsed", "true");
      await page.getByTestId("rain-radar-bar-toggle").click();
      await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute("data-collapsed", "false");
      await expectFrameLoaded(page);
      await page.reload();
      await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute(
        "data-collapsed",
        "false",
        { timeout: 15_000 },
      );
      await expectFrameLoaded(page);
    }

    // Versioned URLs skip frames cached before the fix.
    expect(frameRequests.length).toBeGreaterThan(0);
    for (const url of frameRequests) {
      expect(new URL(url).searchParams.get("v")).toBe(RADAR_FRAME_URL_VERSION);
    }
  });
});

test.describe("uurlijkse verwachting op mobiel toont Beaufort", () => {
  test.beforeEach(({ }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "mobile layout only");
  });

  test("de doorlopende tabel toont Bft zonder afkappen", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await ensureWeatherDetailsVisible(page);
    const scope = visibleWeatherScope(page);
    await expect(scope.getByTestId("forecast-mobile")).toHaveCount(0);
    const table = scope.getByTestId("forecast-table");
    await expect(table).toBeVisible();
    await expect(table.getByText(/Bft \d/).first()).toBeVisible();

    const dayWind = table.getByTestId("forecast-day-wind").first();
    await dayWind.scrollIntoViewIfNeeded();
    await expect(dayWind).toBeVisible();
    await expect(dayWind).toHaveText(/Bft \d/);
    const fits = await dayWind.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return { h: box.height, sw: el.scrollWidth, w: el.clientWidth };
    });
    expect(fits.h).toBeLessThanOrEqual(32);
    expect(fits.sw).toBeLessThanOrEqual(fits.w + 1);
  });
});

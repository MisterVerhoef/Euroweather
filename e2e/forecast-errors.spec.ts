import { expect, test, type Page } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  mockRecentRadarTimes,
  precipPng,
  registerRadarForecastMocks,
  visibleWeatherScope,
} from "./helpers/weather-mocks";

/** Amsterdam calendar day (YYYY-MM-DD) offset from today, so "Vandaag" always matches. */
function amsterdamDayKey(offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000));
}

const TODAY = amsterdamDayKey(0);
const TOMORROW = amsterdamDayKey(1);

function buildHourly48() {
  const hours = [];
  for (let i = 0; i < 48; i++) {
    const day = i < 24 ? TODAY : TOMORROW;
    const h = i % 24;
    hours.push({
      time: `${day}T${String(h).padStart(2, "0")}:00`,
      temperature2m: 10 + (i % 5),
      // 14:00 vandaag: valt binnen de getoonde slice (vanaf 13:00) maar is
      // geen 3-uurs slot, dus pas zichtbaar na "Toon alle uren".
      precipitation: i === 14 ? 2.4 : 0,
      windSpeed10m: 18,
      windDirection10m: 225,
      cloudCover: 60,
      weatherCode: i === 14 ? 61 : 3,
    });
  }
  return hours;
}

const mockForecast = {
  location: {
    latitude: 52.37,
    longitude: 4.9,
    timezone: "Europe/Amsterdam",
  },
  current: {
    time: `${TODAY}T14:00`,
    temperature2m: 11.2,
    precipitation: 0.4,
    windSpeed10m: 18.5,
    windDirection10m: 225,
    cloudCover: 72,
    weatherCode: 3,
  },
  hourly: buildHourly48(),
  source: {
    provider: "open-meteo",
    model: "knmi_harmonie_arome_netherlands",
    retrievedAt: "2026-11-19T13:00:00.000Z",
  },
};

const utrechtSuggestion = {
  id: "wpl-utr",
  label: "Utrecht, Utrecht, Utrecht",
  name: "Utrecht",
  subtitle: "Woonplaats · Utrecht",
  type: "woonplaats",
};

async function mockLocationsAndSelectUtrecht(page: Page) {
  await page.route("**/api/locations?q=*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ results: [utrechtSuggestion] }),
    });
  });

  await page.route("**/api/locations?id=*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        location: {
          id: "wpl-utr",
          name: "Utrecht",
          label: "Utrecht, Utrecht, Utrecht",
          latitude: 52.09,
          longitude: 5.12,
        },
      }),
    });
  });

  await page.goto("/");
  const input = page.getByTestId("location-search-input");
  await input.fill("Utre");
  await expect(page.getByText("Woonplaats · Utrecht")).toBeVisible();
  await page.getByRole("option").first().click();
  await ensureWeatherDetailsVisible(page);
}

test.describe("48h forecast and errors", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/station?*", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: "{}",
      });
    });
    await page.route("**/api/radar/times", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockRecentRadarTimes()),
      });
    });
    await page.route("**/api/radar/frame?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    });
    await registerRadarForecastMocks(page);
    await page.route("**/service.pdok.nl/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: precipPng,
      });
    });
  });

  test("shows 48h forecast with chart and table after selection", async ({
    page,
  }) => {
    await page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockForecast),
      });
    });

    await mockLocationsAndSelectUtrecht(page);

    const scope = visibleWeatherScope(page);
    await ensureWeatherDetailsVisible(page);
    await expect(scope.getByTestId("forecast-48h")).toBeVisible({
      timeout: 15_000,
    });
    await expect(scope.getByTestId("forecast-chart")).toBeVisible();
    await expect(scope.getByTestId("forecast-chart-precip-legend")).toBeVisible();

    // Desktop-paneel en mobiele sheet gebruiken beide de panel-layout: de
    // tabel is altijd zichtbaar en forecast-mobile (alleen in de default-
    // layout) wordt niet gerenderd.
    await expect(scope.getByTestId("forecast-table-wrap")).toBeVisible();
    await expect(scope.getByTestId("forecast-mobile")).toHaveCount(0);
    await expect(scope.getByTestId("forecast-table")).toBeVisible();
    await expect(
      scope.getByRole("columnheader", { name: "Vandaag" }),
    ).toBeVisible();

    // Standaard toont de tabel "Elke 3 uur" vanaf nu; de mock zet 2,4 mm op
    // 14:00 (geen 3-uurs slot), dus klap eerst alle uren open voordat we die
    // cel controleren.
    const toggle = scope.getByTestId("forecast-hour-toggle");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    const rowCount = await scope
      .getByTestId("forecast-table")
      .locator("tbody tr")
      .count();
    expect(rowCount).toBeGreaterThan(16);
    await expect(
      scope.getByTestId("forecast-table").getByRole("cell", { name: "2,4 mm" }),
    ).toBeVisible();

    const input = page.getByTestId("location-search-input");
    // Mobiel is het zoekveld na de keuze ingeklapt (compacte balk); open het
    // eerst via de zoekknop, alleen als het veld niet zichtbaar is.
    if (!(await input.isVisible())) {
      await page.getByTestId("top-panel-search").click();
      await expect(input).toBeVisible();
    }
    await expect(input).toHaveValue("Utrecht");
  });

  test("prefills search from shared URL naam param", async ({ page }) => {
    await page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockForecast),
      });
    });

    await page.goto("/?lat=52.09&lon=5.12&naam=Zwolle");

    await expect(page.getByTestId("location-search-input")).toHaveValue(
      "Zwolle",
      { timeout: 15_000 },
    );
  });

  test("shows upstream error with retry", async ({ page }) => {
    let callCount = 0;
    await page.route("**/api/weather?*", async (route) => {
      callCount += 1;
      if (callCount === 1) {
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            error: { code: "upstream_error", message: "fail" },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockForecast),
      });
    });

    await mockLocationsAndSelectUtrecht(page);

    const alert = page.getByTestId("weather-error");
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await expect(alert).toContainText(
      "Het weermodel is even niet bereikbaar",
    );
    await page.getByRole("button", { name: "Opnieuw proberen" }).click();

    await expect(page.getByTestId("forecast-48h")).toBeVisible({
      timeout: 15_000,
    });
  });

  test("shows out_of_domain without retry", async ({ page }) => {
    await page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "out_of_domain", message: "out" },
        }),
      });
    });

    await mockLocationsAndSelectUtrecht(page);

    const alert = page.getByTestId("weather-domain-alert");
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await expect(alert).toContainText("KNMI-modelgebied");
    await page
      .getByRole("button", { name: "Zoek een plaats in Nederland" })
      .click();
    await expect(page.getByTestId("location-search-input")).toBeFocused();
    await expect(
      page.getByRole("button", { name: "Opnieuw proberen" }),
    ).toHaveCount(0);
  });

  test("out_of_domain search keeps suggestions above the sheet on mobile (ew2-01)", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-chrome",
      "Pass-criterium geldt op 390x844 (project mobile-chrome)",
    );

    await page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "out_of_domain", message: "out" },
        }),
      });
    });

    const amsterdamSuggestion = {
      id: "wpl-ams",
      label: "Amsterdam, Amsterdam, Noord-Holland",
      name: "Amsterdam",
      subtitle: "Woonplaats · Noord-Holland",
      type: "woonplaats",
    };

    await page.route("**/api/locations?q=*", async (route) => {
      const q = (
        new URL(route.request().url()).searchParams.get("q") ?? ""
      ).toLowerCase();
      const results = q.startsWith("amst")
        ? [amsterdamSuggestion]
        : [utrechtSuggestion];
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ results }),
      });
    });

    await page.route("**/api/locations?id=*", async (route) => {
      const id = new URL(route.request().url()).searchParams.get("id");
      const location =
        id === "wpl-ams"
          ? {
              id: "wpl-ams",
              name: "Amsterdam",
              label: amsterdamSuggestion.label,
              latitude: 52.37,
              longitude: 4.9,
            }
          : {
              id: "wpl-utr",
              name: "Utrecht",
              label: utrechtSuggestion.label,
              latitude: 52.09,
              longitude: 5.12,
            };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ location }),
      });
    });

    await page.goto("/");
    const input = page.getByTestId("location-search-input");
    await input.fill("Utre");
    await page.getByRole("option").first().click();

    // Klap de sheet uit via de peek-balk zodat de out_of_domain-melding met
    // de zoekknop in de sheet zichtbaar wordt.
    const sheet = page.getByTestId("weather-bottom-sheet");
    await page.getByTestId("weather-peek-bar").click();
    await expect(sheet).toHaveAttribute("data-sheet-snap", "expanded");
    await expect(page.getByTestId("weather-domain-alert")).toBeVisible({
      timeout: 15_000,
    });

    await page
      .getByRole("button", { name: "Zoek een plaats in Nederland" })
      .click();

    // De sheet klapt in naar peek en het zoekveld krijgt focus.
    await expect(sheet).toHaveAttribute("data-sheet-snap", "peek");
    await expect(input).toBeFocused();

    await input.fill("Amst");
    await expect(page.getByTestId("location-suggestions")).toBeVisible();

    // Pass-criterium ew2-01: elke zichtbare suggestie staat helemaal boven
    // de sheet en een hit-test (elementFromPoint op het midden) raakt de
    // suggestie zelf.
    const seen = await page.evaluate(() => {
      const sheetEl = document.querySelector(
        '[data-testid="weather-bottom-sheet"]',
      );
      const sheetTop = sheetEl?.getBoundingClientRect().top ?? 0;
      return [
        ...document.querySelectorAll(
          '[data-testid="location-suggestions"] [role="option"]',
        ),
      ].map((item) => {
        const rect = item.getBoundingClientRect();
        const hit = document.elementFromPoint(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
        );
        return {
          name: (item.textContent ?? "").trim(),
          bottom: rect.bottom,
          sheetTop,
          hitInside: hit ? item.contains(hit) : false,
        };
      });
    });
    expect(seen.length).toBeGreaterThan(0);
    for (const suggestion of seen) {
      expect(
        suggestion.bottom,
        `${suggestion.name} ligt helemaal boven de sheet`,
      ).toBeLessThanOrEqual(suggestion.sheetTop);
      expect(
        suggestion.hitInside,
        `${suggestion.name} hit-test raakt de suggestie`,
      ).toBe(true);
    }

    // Tikken op Amsterdam selecteert die plaats.
    await page.getByRole("option", { name: /Amsterdam/ }).click();
    await expect(page).toHaveURL(/naam=Amsterdam/);
  });

  test("shows rate_limited without retry", async ({ page }) => {
    await page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "rate_limited", message: "slow down" },
        }),
      });
    });

    await mockLocationsAndSelectUtrecht(page);

    const alert = page.getByTestId("weather-error");
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await expect(alert).toContainText("Te veel verzoeken");
    await expect(
      page.getByRole("button", { name: "Opnieuw proberen" }),
    ).toHaveCount(0);
  });

  test("keeps stale forecast on failed refresh", async ({ page }) => {
    test.setTimeout(60_000);
    let callCount = 0;
    await page.route("**/api/weather?*", async (route) => {
      callCount += 1;
      if (callCount === 1) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(mockForecast),
        });
        return;
      }
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "upstream_error", message: "fail" },
        }),
      });
    });

    await mockLocationsAndSelectUtrecht(page);
    const weatherScope = visibleWeatherScope(page);
    await expect(weatherScope.getByTestId("current-weather-card")).toBeVisible({
      timeout: 20_000,
    });

    const search = page.getByTestId("location-search-input");
    // Mobiel is het zoekveld na de keuze ingeklapt (compacte balk); open het
    // eerst via de zoekknop, alleen als het veld niet zichtbaar is.
    if (!(await search.isVisible())) {
      await page.getByTestId("top-panel-search").click();
      await expect(search).toBeVisible();
    }
    await search.fill("Utre");
    await expect(page.getByTestId("location-suggestions")).toBeVisible();
    await search.press("Enter");
    await ensureWeatherDetailsVisible(page);
    await expect(weatherScope.getByTestId("stale-data-notice")).toBeVisible({
      timeout: 20_000,
    });
    await expect(weatherScope.getByTestId("current-weather-card")).toBeVisible();
    await expect(weatherScope.getByTestId("forecast-48h")).toBeVisible();
  });

  test("shows offline error when navigator is offline", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        get: () => false,
      });
    });

    await page.route("**/api/weather?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockForecast),
      });
    });

    await page.goto("/?lat=52.09&lon=5.12&naam=Utrecht");
    await ensureWeatherDetailsVisible(page);

    const alert = visibleWeatherScope(page).getByTestId("weather-error");
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await expect(alert).toContainText("internetverbinding");
    await expect(
      page.getByRole("button", { name: "Opnieuw proberen" }),
    ).toBeVisible();
  });
});
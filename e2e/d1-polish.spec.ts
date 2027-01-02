import { expect, test, type Page } from "@playwright/test";

import {
  ensureWeatherDetailsVisible,
  mockForecast,
  openAmsterdamOnMap,
  visibleWeatherScope,
} from "./helpers/weather-mocks";

function frostForecast() {
  const forecast = structuredClone(mockForecast) as typeof mockForecast;
  const day = forecast.daily[0];
  if (day) {
    day.temperatureMin = -4;
    day.temperatureMax = -1;
    day.precipitationSum = 2.4;
    day.weatherCode = 81;
  }
  for (const hour of forecast.hourly) {
    hour.temperature2m = -2;
    hour.weatherCode = 61;
    hour.precipitation = Math.max(hour.precipitation, 1.2);
  }
  return forecast;
}

/** bounding boxes van de gegeven testids mogen elkaar niet overlappen (0-1 px raken mag). */
async function expectNoOverlap(page: Page, testIds: string[]) {
  const boxes = await Promise.all(testIds.map((id) => page.getByTestId(id).boundingBox()));
  for (const [index, box] of boxes.entries()) {
    expect(box, `${testIds[index]} is zichtbaar`).not.toBeNull();
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      expect(
        overlapX <= 1 || overlapY <= 1,
        `${testIds[i]} overlapt ${testIds[j]} (overlap ${overlapX.toFixed(1)}x${overlapY.toFixed(1)}px)`,
      ).toBe(true);
    }
  }
}

async function expectCloudsLabelComplete(page: Page) {
  const label = page.getByTestId("clouds-toggle-label");
  await expect(label).toBeVisible();
  const text = (await label.innerText()).trim();
  if (text !== "Bewolking") {
    // Kort label toegestaan, maar dan moet de chip een volledige aria-label hebben.
    const toggleLabel = await page.getByTestId("clouds-toggle").getAttribute("aria-label");
    expect(toggleLabel ?? "").toContain("Bewolking");
  } else {
    expect(text).not.toContain("…");
  }
}

async function expandRadarBarIfNeeded(page: Page) {
  const cloudsToggle = page.getByTestId("clouds-toggle");
  if (await cloudsToggle.isVisible()) {
    return;
  }
  const expand = page.getByRole("button", { name: "Radarbalk uitklappen" });
  await expect(expand).toBeVisible({ timeout: 10_000 });
  await expand.click();
  await expect(cloudsToggle).toBeVisible({ timeout: 10_000 });
}

/**
 * Mobiel staan de laagknoppen bewust in het uitklapbare lagenpaneel
 * (mobile-radar-layers-panel) in plaats van los in de radarbalk. Controleer
 * dat alle zichtbare laagbediening binnen het paneel én de radarbalk blijft
 * en tapdoelen van minstens 44×44 heeft.
 */
async function expectLayerControlsInsideBar(page: Page) {
  const chromeBox = await page.getByTestId("rain-radar-chrome").boundingBox();
  const panelBox = await page.getByTestId("mobile-radar-layers-panel").boundingBox();
  expect(chromeBox).not.toBeNull();
  expect(panelBox).not.toBeNull();
  for (const id of [
    "model-layer-toggle",
    "atmosphere-toggle",
    "clouds-toggle",
    "clouds-band",
    "rain-radar-legend-toggle",
  ]) {
    const loc = page.getByTestId(id);
    if ((await loc.count()) === 0 || !(await loc.first().isVisible())) {
      continue;
    }
    const box = await loc.first().boundingBox();
    expect(box, `${id} is zichtbaar`).not.toBeNull();
    expect(box!.width, `${id} width`).toBeGreaterThanOrEqual(44);
    expect(box!.height, `${id} height`).toBeGreaterThanOrEqual(44);
    expect(box!.x, `${id} links binnen paneel`).toBeGreaterThanOrEqual(panelBox!.x - 0.5);
    expect(box!.y, `${id} boven binnen paneel`).toBeGreaterThanOrEqual(panelBox!.y - 0.5);
    expect(box!.x + box!.width, `${id} rechts binnen paneel`).toBeLessThanOrEqual(
      panelBox!.x + panelBox!.width + 0.5,
    );
    expect(box!.y + box!.height, `${id} onder binnen paneel`).toBeLessThanOrEqual(
      panelBox!.y + panelBox!.height + 0.5,
    );
    expect(box!.x, `${id} links binnen balk`).toBeGreaterThanOrEqual(chromeBox!.x - 0.5);
    expect(box!.x + box!.width, `${id} rechts binnen balk`).toBeLessThanOrEqual(
      chromeBox!.x + chromeBox!.width + 0.5,
    );
    expect(box!.y + box!.height, `${id} onder binnen balk`).toBeLessThanOrEqual(
      chromeBox!.y + chromeBox!.height + 0.5,
    );
  }
}

test.describe("D1 polish", () => {
  test.describe.configure({ timeout: 60_000 });

  test("bij vorst en neerslag staat een sneeuwicoon in uur- en dagrijen", async ({ page }) => {
    const forecast = frostForecast();
    const frostDay = forecast.daily[0]!.date;
    await openAmsterdamOnMap(page, { forecast });
    await ensureWeatherDetailsVisible(page);
    const scope = visibleWeatherScope(page);
    const dayRow = scope.getByTestId(`forecast-day-row-${frostDay}`);
    await expect(dayRow).toBeVisible();
    await expect(dayRow.getByRole("img", { name: /sneeuw/i }).or(dayRow.locator("span[aria-label*='neeuw' i]"))).toBeVisible();
    await expect(dayRow.locator("svg[data-glyph='snow']")).toBeVisible();

    await expect(scope.getByTestId("forecast-hour-wind").first()).toBeVisible();
    await expect(scope.getByRole("row", { name: /^\d{2}:\d{2}.*sneeuw/i }).first()).toBeVisible();
  });

  test("uur- en dagrijen gebruiken dezelfde windvorm (letters, geen pijl)", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await ensureWeatherDetailsVisible(page);
    const scope = visibleWeatherScope(page);
    const hourWind = scope.getByTestId("forecast-hour-wind").first();
    const dayWind = scope.getByTestId("forecast-day-wind").first();
    await expect(hourWind).toBeVisible();
    await expect(dayWind).toBeVisible();
    await expect(hourWind).toHaveText(/^(Windstil|Bft \d+ (N|NO|O|ZO|Z|ZW|W|NW))$/);
    await expect(dayWind).toHaveText(/^(Windstil|Bft \d+ (N|NO|O|ZO|Z|ZW|W|NW))$/);
    await expect(hourWind.locator("svg")).toHaveCount(0);
    await expect(dayWind.locator("svg")).toHaveCount(0);
  });

  test("op 375 toont de mini-legenda de bewolkingsschaal als de laag aan staat", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Alleen 375");
    await page.setViewportSize({ width: 375, height: 812 });
    await openAmsterdamOnMap(page);
    await expandRadarBarIfNeeded(page);
    const toggle = page.getByTestId("clouds-toggle");
    if ((await toggle.getAttribute("aria-pressed")) !== "true") {
      await toggle.click();
    }
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("rain-radar-map")).toHaveAttribute("data-clouds", "on", {
      timeout: 15_000,
    });
    await expect(page.getByTestId("rain-radar-legend-strip")).toBeVisible();
    await expect(page.getByTestId("rain-radar-legend-clouds-strip")).toBeVisible();
  });

  test("op 375 staan de laagknoppen in het uitklapbare lagenpaneel, zonder overlap", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chrome", "Alleen 375");
    await page.setViewportSize({ width: 375, height: 812 });
    await openAmsterdamOnMap(page);
    await expandRadarBarIfNeeded(page);

    const toggle = page.getByTestId("clouds-toggle");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    // De laagknoppen staan op mobiel bewust niet meer los in de radarbalk,
    // maar in het uitklapbare lagenpaneel (mobile-radar-layers-panel met
    // .mobile-radar-layers-toggles, flex-wrap). Op 375 px wrappen de pills
    // over twee rijen, dus de Bewolking-chip staat niet meer rechts in de
    // balk. Controleer de nieuwe indeling: binnen paneel en balk, tapdoelen
    // >= 44×44 en geen overlap.
    await expect(page.getByTestId("mobile-radar-layers-panel")).toBeVisible();

    // Laag uit: label compleet en geen overlap in het lagenpaneel.
    await expectCloudsLabelComplete(page);
    await expectNoOverlap(page, [
      "rain-radar-legend-toggle",
      "model-layer-toggle",
      "rain-radar-legend-strip",
      "clouds-toggle",
    ]);
    await expectLayerControlsInsideBar(page);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("clouds-band")).toBeVisible();

    // Laag aan: label compleet (incl. ✓), bewolkingsschaal zichtbaar en
    // niets overlapt in het lagenpaneel.
    await expectCloudsLabelComplete(page);
    await expect(page.getByTestId("rain-radar-legend-clouds-strip")).toBeVisible();
    await expectNoOverlap(page, [
      "rain-radar-legend-toggle",
      "model-layer-toggle",
      "rain-radar-legend-strip",
      "rain-radar-legend-clouds-strip",
      "clouds-toggle",
    ]);
    await expectLayerControlsInsideBar(page);
  });

  test("de kolomkop boven neerslag is Neerslag, geen Regen", async ({ page }, testInfo) => {
    if (testInfo.project.name === "mobile-chrome") {
      await page.setViewportSize({ width: 375, height: 812 });
    }
    await openAmsterdamOnMap(page);
    await ensureWeatherDetailsVisible(page);
    const scope = visibleWeatherScope(page);
    const head = scope.getByTestId("forecast-table").locator("thead");
    const precipHeader = head.locator("th").filter({ hasText: /^(neerslag|regen)$/i });
    await expect(precipHeader).toHaveCount(1);
    await expect(precipHeader).toHaveText("Neerslag");
    await expect(head).not.toContainText(/regen/i);
    const windHeader = head.locator("th").filter({ hasText: /^wind$/i });
    await expect(windHeader).toBeVisible();
    const precipMetrics = await precipHeader.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const ink = range.getBoundingClientRect();
      return {
        fitsOnOneLine: el.scrollWidth <= el.clientWidth + 1 && ink.height <= 22,
        right: ink.right,
      };
    });
    const windLeft = await windHeader.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect().left;
    });
    expect(precipMetrics.fitsOnOneLine, "Neerslag past op één regel").toBe(true);
    expect(
      windLeft - precipMetrics.right,
      "de tekst van Neerslag en Wind mag niet overlappen",
    ).toBeGreaterThanOrEqual(2);
  });

  test("toelichting gebruikt geen restjargon", async ({ page }) => {
    await openAmsterdamOnMap(page);
    await ensureWeatherDetailsVisible(page);
    const scope = visibleWeatherScope(page);
    await expect(scope.getByTestId("forecast-48h")).toBeVisible();
    await expect(scope.getByText("Vanaf hier: grover model dan de uren hierboven")).toBeVisible();
    const panelText = await scope.innerText();
    expect(panelText).not.toMatch(/ECMWF-ensemble/);
    expect(panelText).not.toMatch(/korte-termijnmodel/);
    expect(panelText).not.toMatch(/ECMWF-model/);
    expect(panelText).not.toMatch(/HARMONIE-uurwaarde/);
  });
});

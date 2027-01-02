import { expect, test, type Page } from "@playwright/test";

import { registerBaselineMocks, registerModelGridMock } from "./helpers/weather-mocks";
import { zoomUntil } from "./helpers/map-zoom";

type Rect = { x: number; y: number; width: number; height: number };

async function openAmsterdam(page: Page, options: { counter?: { count: number }; status?: number } = {}) {
  await registerBaselineMocks(page);
  await registerModelGridMock(page, options);
  await page.goto("/?lat=52.37&lon=4.9&naam=Amsterdam");
  await expect(page.getByTestId("rain-radar-map")).toHaveAttribute(
    "data-radar-frame",
    "loaded",
    { timeout: 45_000 },
  );
  await expect(page.getByTestId("station-marker").first()).toBeAttached({ timeout: 15_000 });
}


async function pauseRadarAnimation(page: Page) {
  const buttons = page.locator(
    '[data-testid="rain-radar-play"], [data-testid="rain-radar-mini-play"]',
  );
  const count = await buttons.count();
  for (let i = 0; i < count; i += 1) {
    const button = buttons.nth(i);
    if ((await button.isVisible()) && (await button.getAttribute("aria-pressed")) === "true") {
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "false");
      return;
    }
  }
}

async function visibleBoxes(page: Page, selector: string, hiddenClass: string): Promise<Rect[]> {
  return page.locator(selector).evaluateAll(
    (elements, hidden) =>
      elements
        .filter((element) => !element.classList.contains(hidden))
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
        })
        .filter((rect) => rect.width > 0 && rect.height > 0),
    hiddenClass,
  );
}

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

async function expectModelLabelsClear(page: Page) {
  const labels = await visibleBoxes(page, '[data-testid="model-grid-label"]', "model-grid-label--hidden");
  const stations = await visibleBoxes(page, '[data-testid="station-marker"]', "station-marker--hidden");
  expect(labels.length).toBeGreaterThan(0);
  // Plain loops + one assertion: hundreds of labels at low zoom would mean
  // tens of thousands of expect() calls.
  const collisions: string[] = [];
  for (const label of labels) {
    for (const station of stations) {
      if (overlaps(label, station)) {
        collisions.push(`label ${JSON.stringify(label)} x station ${JSON.stringify(station)}`);
      }
    }
  }
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) {
      if (overlaps(labels[i], labels[j])) {
        collisions.push(`label ${JSON.stringify(labels[i])} x label ${JSON.stringify(labels[j])}`);
      }
    }
  }
  expect(collisions.slice(0, 5)).toEqual([]);
}

test.describe("Verwachting (model) layer", () => {
  test("off by default: no labels; one model request feeds the station icons", async ({
    page,
  }) => {
    const counter = { count: 0 };
    await openAmsterdam(page, { counter });
    const toggle = page.getByTestId("model-layer-toggle");
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(toggle).toContainText("Verwachting (model)");
    await expect(page.getByTestId("model-grid-label")).toHaveCount(0);
    // Loaded in the background for the weather pictograms on station markers.
    await expect.poll(() => counter.count).toBe(1);
  });

  test("toggle on: one request, accent pill with model hour, no fetch on zoom/pan, labels clear of stations", async ({
    page,
  }) => {
    const counter = { count: 0 };
    await openAmsterdam(page, { counter });
    const toggle = page.getByTestId("model-layer-toggle");
    const offBackground = await toggle.evaluate((el) => getComputedStyle(el).backgroundColor);
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    // The on state is visible without the caption: filled accent + check.
    await expect
      .poll(() => toggle.evaluate((el) => getComputedStyle(el).backgroundColor))
      .not.toBe(offBackground);
    await expect(toggle.locator(".map-layer-toggle__check")).toBeVisible();
    // The model hour sits in the pill itself (desktop and mobile).
    // innerText = only the rendered (desktop or mobile) variant.
    await expect
      .poll(() => page.getByTestId("model-layer-toggle-label").innerText())
      .toMatch(/^Verwachting \(model\) \d{2}:\d{2}$/);
    await expect(page.getByTestId("model-grid-label").first()).toBeAttached({ timeout: 10_000 });
    await expect(page.getByTestId("model-layer-caption")).toContainText(
      "Uurwaarde van het model · geen meting",
    );
    await expect(page.getByTestId("model-layer-summary")).toContainText(
      /Verwachting \(model\) voor \d{2}:\d{2}: .*° tot .*° in Nederland/,
    );
    // Labels are decorative for assistive tech; the summary carries the values.
    await expect(page.getByTestId("model-grid-label").first()).toHaveAttribute("aria-hidden", "true");
    await expectModelLabelsClear(page);

    await page.locator(".maplibregl-ctrl-zoom-out").click();
    await page.waitForTimeout(800);
    await expectModelLabelsClear(page);
    await page.locator(".maplibregl-ctrl-zoom-in").click();
    await page.waitForTimeout(800);
    expect(counter.count).toBe(1);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    // Same name off and on, on every viewport.
    await expect.poll(() => page.getByTestId("model-layer-toggle-label").innerText()).toBe(
      "Verwachting (model)",
    );
    await expect(page.getByTestId("model-grid-label")).toHaveCount(0);
    await expect(page.locator(".station-marker--dimmed")).toHaveCount(0);
  });

  test("model values win over land near Amsterdam; stations are dimmed", async ({ page }) => {
    await openAmsterdam(page);
    await pauseRadarAnimation(page);
    await page.getByTestId("model-layer-toggle").click();
    await expect(page.getByTestId("model-grid-label").first()).toBeAttached({ timeout: 10_000 });
    await page.waitForTimeout(500);
    // Grid points over Noord-/Zuid-Holland, Utrecht and Flevoland (land).
    const overLand = await page
      .locator('[data-testid="model-grid-label"]:not(.model-grid-label--hidden)')
      .evaluateAll((elements) =>
        elements
          .map((element) => (element as HTMLElement).dataset.pointId ?? "")
          .map((id) => id.split("_").map(Number))
          .filter(([lat, lon]) => lat >= 51.9 && lat <= 52.7 && lon >= 4.5 && lon <= 6.0).length,
      );
    // Every viewport skips labels on major place names (e.g. Purmerend);
    // mobile also thins to every second grid point.
    expect(overLand).toBeGreaterThanOrEqual(test.info().project.name === "mobile-chrome" ? 4 : 5);
    const label = page.locator('[data-testid="model-grid-label"]:not(.model-grid-label--hidden)').first();
    await expect(label).toHaveCSS("font-size", "12px");
    // Compact translucent theme pill with theme text — not a solid station chip.
    // Labelkleur volgt var(--foreground): #0f172a in licht modus.
    await expect(label).toHaveCSS("color", "rgb(15, 23, 42)");
    await expect(label).toHaveCSS("font-style", "italic");
    await expect(label).toHaveCSS("border-top-style", "none");
    await expect(label).toHaveCSS("background-color", "color(srgb 1 1 1 / 0.85)");
    await expect(label).toHaveCSS("border-top-left-radius", "999px");
    const icon = label.locator(".model-grid-label__icon svg");
    await expect(icon).toHaveCSS("width", "12px");
    await expect(page.locator(".station-marker--dimmed").first()).toBeAttached();
    await expectModelLabelsClear(page);
  });

  test("keyboard: the toggle is within 4 Tabs of the search field, with a focus ring", async ({
    page,
  }) => {
    await openAmsterdam(page);
    await page.getByTestId("location-search-input").focus();
    let reached = false;
    for (let i = 0; i < 4 && !reached; i++) {
      await page.keyboard.press("Tab");
      reached = await page
        .getByTestId("model-layer-toggle")
        .evaluate((el) => el === document.activeElement);
    }
    expect(reached).toBe(true);
    const toggle = page.getByTestId("model-layer-toggle");
    const outline = await toggle.evaluate((el) => {
      const style = getComputedStyle(el);
      return `${style.outlineStyle} ${style.outlineWidth} ${style.boxShadow}`;
    });
    expect(outline).not.toBe("none 0px none");
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
  });


  test("zoom is capped at 13; above zoom 10 the layer hides with a hint", async ({ page }) => {
    test.setTimeout(90_000);
    await openAmsterdam(page);
    await pauseRadarAnimation(page);
    await page.getByTestId("model-layer-toggle").click();
    await expect(page.getByTestId("model-grid-label").first()).toBeAttached({ timeout: 10_000 });
    const map = page.getByTestId("rain-radar-map");
    const zoomIn = page.locator(".maplibregl-ctrl-zoom-in");
    const appZoom = async () => Number(await map.getAttribute("data-map-zoom"));
    // Click until MapLibre disables zoom-in (it does so once the animation at
    // maxZoom ends); tolerant of slow CI animations. The click gets a generous
    // timeout: on mobile Playwright waits for scheduled navigations, which can
    // take over a second per click.
    await expect(async () => {
      if (!(await zoomIn.isDisabled())) {
        await zoomIn.click({ timeout: 5_000 }).catch(() => {});
      }
      await expect(zoomIn).toBeDisabled({ timeout: 1_500 });
    }).toPass({ timeout: 40_000 });
    await expect.poll(appZoom).toBe(13);
    await expect(zoomIn).toBeDisabled();
    await expect(page.getByTestId("model-zoom-hint")).toHaveText("Zoom uit voor het modelraster");
    await expect(page.getByTestId("model-zoom-hint")).toBeVisible();
    await expect(page.getByTestId("model-grid-label")).toHaveCount(0);
    await expect(page.locator(".station-marker--dimmed")).toHaveCount(0);

    const zoomOut = page.locator(".maplibregl-ctrl-zoom-out");
    for (let i = 0; i < 6 && (await appZoom()) > 10; i++) {
      const before = await appZoom();
      await zoomOut.click();
      await expect.poll(appZoom, { timeout: 10_000 }).toBeLessThan(before);
    }
    await expect.poll(appZoom).toBeLessThanOrEqual(10);
    await expect(page.getByTestId("model-zoom-hint")).toHaveCount(0);
    await expect(page.getByTestId("model-grid-label").first()).toBeAttached();
  });

  test("ew2-02: op mobiel blijft de zoomhint >= 8 px boven het uitgeklapte radarpaneel", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "mobile-chrome",
      "Pass-criterium geldt op 390x844 (project mobile-chrome)",
    );
    test.setTimeout(180_000);
    await openAmsterdam(page);
    await pauseRadarAnimation(page);
    // Het pass-criterium geldt voor het uitgeklapte radarpaneel (de default
    // storage state van de config klapt de balk uit).
    await expect(page.getByTestId("rain-radar-chrome")).toBeVisible();
    await expect(page.getByTestId("rain-radar-chrome")).toHaveAttribute("data-collapsed", "false");

    // De hint verschijnt alleen als de modellaag aan staat en de zoom boven
    // de modeldrempel (10) ligt.
    const modelToggle = page.getByTestId("model-layer-toggle");
    await expect(modelToggle).toBeVisible();
    if ((await modelToggle.getAttribute("aria-pressed")) !== "true") {
      await modelToggle.click();
    }
    await expect(modelToggle).toHaveAttribute("aria-pressed", "true");

    const hint = page.getByTestId("model-zoom-hint");

    // Een hogere balk verandert de fitPadding en framet de kaart opnieuw
    // (zoom reset), dus na elke toestandswissel weer inzoomen tot de hint
    // terug is. Eerst wachten tot de gemeten balkhoogte
    // (--radar-chrome-height) overeenkomt met de werkelijke balk, dan staat
    // de hint op zijn definitieve positie.
    const settleChromeHeight = async () => {
      await expect
        .poll(async () =>
          page.evaluate(() => {
            const app = document.querySelector(".map-first-app");
            const bar = document.querySelector('[data-testid="rain-radar-chrome"]');
            if (!app || !bar) {
              return Number.NaN;
            }
            const measured = Number.parseFloat(
              getComputedStyle(app).getPropertyValue("--radar-chrome-height"),
            );
            return Math.abs(measured - bar.getBoundingClientRect().height);
          }),
        )
        .toBeLessThan(1);
    };
    const zoomToHint = async () => {
      await zoomUntil(page, (zoom) => zoom >= 11, "in", { stopOnDisabled: true });
      await expect(hint).toBeVisible({ timeout: 15_000 });
    };
    const hintGapPx = () =>
      page.evaluate(() => {
        const hintRect = document
          .querySelector('[data-testid="model-zoom-hint"]')
          ?.getBoundingClientRect();
        const barRect = document
          .querySelector('[data-testid="rain-radar-chrome"]')
          ?.getBoundingClientRect();
        return hintRect && barRect ? barRect.top - hintRect.bottom : Number.NaN;
      });
    const setToggle = async (testId: string, on: boolean) => {
      const toggle = page.getByTestId(testId);
      if ((await toggle.getAttribute("aria-pressed")) === String(on)) {
        return;
      }
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-pressed", String(on));
    };
    // Pass-criterium ew2-02: afstand onderkant hint -> bovenkant radarpaneel
    // >= 8 px, in elke toestand.
    const expectGap = async (state: string) => {
      // Een laattijdige reframe (zoom reset) kan de hint net verbergen op
      // het meetmoment; in dat geval opnieuw inzoomen en meten.
      let gap = Number.NaN;
      for (let attempt = 0; attempt < 3 && !Number.isFinite(gap); attempt += 1) {
        await settleChromeHeight();
        await zoomToHint();
        gap = await hintGapPx();
      }
      expect(gap, `gat hint -> radarpaneel (${state})`).toBeGreaterThanOrEqual(8);
    };

    // (1) Uitgeklapt zonder extra lagen: alleen de modellaag aan, legenda dicht.
    await expectGap("uitgeklapt zonder extra lagen");

    // (2) Met lagen open: ook atmosfeer- en bewolkingslaag aan, legenda dicht.
    await setToggle("atmosphere-toggle", true);
    await setToggle("clouds-toggle", true);
    await expectGap("met lagen open");

    // (3) Met de legenda open: alleen de modellaag aan, legenda uitgeklapt.
    await setToggle("atmosphere-toggle", false);
    await setToggle("clouds-toggle", false);
    const legendToggle = page.getByTestId("rain-radar-legend-toggle");
    if (await legendToggle.isVisible()) {
      await legendToggle.click();
    }
    await expect(
      page.getByTestId("rain-radar-legend").getByRole("button", { name: "Sluiten", exact: true }),
    ).toBeVisible();
    await expectGap("met de legenda open");

    // (4) Met alle lagen aan: model + atmosfeer + bewolking, legenda open.
    await setToggle("atmosphere-toggle", true);
    await setToggle("clouds-toggle", true);
    await expectGap("met alle lagen aan");
  });

  test("choice is remembered after a reload", async ({ page }) => {
    await openAmsterdam(page);
    await pauseRadarAnimation(page);
    await page.getByTestId("model-layer-toggle").click();
    await expect(page.getByTestId("model-grid-label").first()).toBeAttached({ timeout: 10_000 });
    await page.reload();
    await expect(page.getByTestId("model-layer-toggle")).toHaveAttribute("aria-pressed", "true", {
      timeout: 45_000,
    });
    await expect(page.getByTestId("model-grid-label").first()).toBeAttached({ timeout: 15_000 });
  });

  test("upstream failure: clear note, no labels, map keeps working", async ({ page }) => {
    await openAmsterdam(page, { status: 503 });
    await page.getByTestId("model-layer-toggle").click();
    await expect(page.getByTestId("model-layer-caption")).toContainText(
      "Verwachting (model) tijdelijk niet beschikbaar",
    );
    await expect(page.getByTestId("model-grid-label")).toHaveCount(0);
    await expect(page.getByTestId("station-marker").first()).toBeAttached();
  });
});

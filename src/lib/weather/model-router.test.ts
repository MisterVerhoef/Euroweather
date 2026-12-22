import { describe, expect, it } from "vitest";

import { resolveRegionalForecastModel } from "./model-router";

describe("resolveRegionalForecastModel", () => {
  it("always selects KNMI HARMONIE-AROME in nl mode", () => {
    const selection = resolveRegionalForecastModel(52.37, 4.9, "nl");
    expect(selection.model).toBe("knmi_seamless");
    expect(selection.primaryLabel).toBe("KNMI HARMONIE-AROME");
    expect(selection.primaryResolution).toBe("2 km");
  });

  it("picks KNMI HARMONIE-AROME for Benelux coordinates in eu mode", () => {
    const selection = resolveRegionalForecastModel(50.85, 4.35, "eu");
    expect(selection.model).toBe("knmi_seamless");
    expect(selection.regionLabel).toBe("Benelux");
  });

  it("picks Météo-France AROME for Paris in eu mode", () => {
    const selection = resolveRegionalForecastModel(48.8566, 2.3522, "eu");
    expect(selection.model).toBe("meteofrance_seamless");
    expect(selection.primaryLabel).toBe("Météo-France AROME");
  });

  it("picks DWD ICON-EU for Zürich and Berlin in eu mode", () => {
    expect(resolveRegionalForecastModel(47.3769, 8.5417, "eu").model).toBe("icon_seamless");
    expect(resolveRegionalForecastModel(52.52, 13.405, "eu").model).toBe("icon_seamless");
  });

  it("picks MET Nordic for Oslo and Stockholm in eu mode", () => {
    expect(resolveRegionalForecastModel(59.9139, 10.7522, "eu").model).toBe("metno_seamless");
    expect(resolveRegionalForecastModel(59.3293, 18.0686, "eu").model).toBe("metno_seamless");
  });

  it("falls back to ECMWF IFS for Madrid and Rome in eu mode", () => {
    expect(resolveRegionalForecastModel(40.4168, -3.7038, "eu").model).toBe("ecmwf_ifs025");
    expect(resolveRegionalForecastModel(41.9028, 12.4964, "eu").model).toBe("ecmwf_ifs025");
  });
});

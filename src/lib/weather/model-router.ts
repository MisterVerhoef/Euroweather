import type { RegionScope } from "@/lib/region/constants";

export type OpenMeteoRegionalModelId =
  | "knmi_seamless"
  | "icon_seamless"
  | "meteofrance_seamless"
  | "metno_seamless"
  | "ecmwf_ifs025";

export type RegionalModelSelection = {
  model: OpenMeteoRegionalModelId;
  primaryLabel: string;
  primaryResolution: string;
  secondaryLabel: string;
  secondaryResolution: string;
  regionLabel: string;
};

/**
 * Picks the highest-resolution open meteorological model available on Open-Meteo
 * (keyless public API) for a coordinate in the Netherlands or Europe.
 */
export function resolveRegionalForecastModel(
  latitude: number,
  longitude: number,
  region: RegionScope = "nl",
): RegionalModelSelection {
  if (region === "nl") {
    return {
      model: "knmi_seamless",
      primaryLabel: "KNMI HARMONIE-AROME",
      primaryResolution: "2 km",
      secondaryLabel: "ECMWF IFS",
      secondaryResolution: "9 km",
      regionLabel: "Nederland",
    };
  }

  // Benelux
  if (latitude >= 49.5 && latitude <= 53.8 && longitude >= 2.5 && longitude <= 7.3) {
    return {
      model: "knmi_seamless",
      primaryLabel: "KNMI HARMONIE-AROME",
      primaryResolution: "2 km",
      secondaryLabel: "ECMWF IFS",
      secondaryResolution: "9 km",
      regionLabel: "Benelux",
    };
  }

  // France & Western Alps
  if (latitude >= 41.3 && latitude <= 51.2 && longitude >= -5.2 && longitude < 6.0) {
    return {
      model: "meteofrance_seamless",
      primaryLabel: "Météo-France AROME",
      primaryResolution: "1,3–10 km",
      secondaryLabel: "ECMWF IFS",
      secondaryResolution: "9 km",
      regionLabel: "Frankrijk",
    };
  }

  // Nordics & North Sea
  if (latitude >= 54.5 && latitude <= 71.5 && longitude >= 4.0 && longitude <= 31.5) {
    return {
      model: "metno_seamless",
      primaryLabel: "MET Nordic",
      primaryResolution: "2,5 km",
      secondaryLabel: "ECMWF IFS",
      secondaryResolution: "9 km",
      regionLabel: "Scandinavië",
    };
  }

  // DACH & Central Europe
  if (latitude >= 45.8 && latitude <= 55.2 && longitude >= 5.8 && longitude <= 18.0) {
    return {
      model: "icon_seamless",
      primaryLabel: "DWD ICON-EU",
      primaryResolution: "2–7 km",
      secondaryLabel: "ECMWF IFS",
      secondaryResolution: "9 km",
      regionLabel: "Centraal-Europa",
    };
  }

  return {
    model: "ecmwf_ifs025",
    primaryLabel: "ECMWF IFS",
    primaryResolution: "9 km",
    secondaryLabel: "ECMWF Ensemble",
    secondaryResolution: "0,25°",
    regionLabel: "Europa",
  };
}
